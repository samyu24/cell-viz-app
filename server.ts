import express, { Response } from 'express';
import path from 'path';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import multer from 'multer';
import fs from 'fs';
import os from 'os';
import { execFile } from 'child_process';
import { promisify } from 'util';

import {
  getDb,
  dbGet,
  dbQuery,
  dbRun,
} from './src/server/db.js';

import {
  AuthRequest,
  authenticateToken,
  generateTokens,
  hashPassword,
  comparePassword,
  checkExperimentAccess,
  logAudit,
  JWT_SECRET,
} from './src/server/auth.js';

import { analyzeMttPlate } from './src/server/mttEngine.js';
import { analyzeFluorescenceChannels } from './src/server/fluorescenceEngine.js';
import { Jimp } from 'jimp';
import { User, Experiment, Analysis, WellData } from './src/types/index.js';

const PORT = Number(process.env.PORT) || 3000;

const execFileAsync = promisify(execFile);

async function startServer() {
  // ==========================================
  // INITIALIZE DATABASE
  // ==========================================

  await getDb();

  const app = express();
  app.disable('x-powered-by');

  // ==========================================
  // SECURITY HEADERS & REQUEST LOGGER
  // ==========================================

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' data: blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'self';"
    );
    console.log(`[REQUEST] ${req.method} ${req.path}`);
    next();
  });

  // Trust first proxy layer
  app.set('trust proxy', 1);

  // ==========================================
  // CORS
  // ==========================================

  const allowedOrigins = new Set([
    process.env.FRONTEND_URL || 'http://localhost:5173',
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
  ]);

  app.use(cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }));

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // ==========================================
  // RATE LIMITING
  // ==========================================

  const rateLimitMax = Number(process.env.RATE_LIMIT_MAX || 200);

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number.isFinite(rateLimitMax) && rateLimitMax > 0 ? rateLimitMax : 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many requests from this IP, please try again later.'
    },
  });

  app.use('/api/', apiLimiter);

  // ==========================================
  // HEALTH CHECK
  // ==========================================

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'cellviz-pro',
      timestamp: new Date().toISOString(),
    });
  });

  // ==========================================
  // SEED INITIAL DATA
  // ==========================================

  await seedInitialData();

  // ==========================================
  // AUTHENTICATION ROUTES
  // ==========================================

  const signupSchema = z.object({
    email: z.string().email(),
    password: z.string().min(6).max(128),
    name: z.string().max(120).optional(),
    role: z.enum(['researcher', 'viewer'])
      .optional()
      .default('researcher'),
  });

  // ------------------------------------------
  // SIGNUP
  // ------------------------------------------

  app.post('/api/auth/signup', async (req, res): Promise<void> => {
    try {
      const {
        email,
        password,
        name,
        role
      } = signupSchema.parse(req.body);

      const existing = await dbGet(
        'SELECT id FROM users WHERE email = ?',
        [email]
      );

      if (existing) {
        res.status(400).json({
          error: 'User with this email already exists'
        });
        return;
      }

      const id =
        'usr_' +
        Math.random().toString(36).substring(2, 11) +
        Date.now();

      const pwHash = hashPassword(password);
      const createdAt = new Date().toISOString();

      await dbRun(
        `INSERT INTO users
        (id, email, password_hash, role, name, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`,
        [
          id,
          email,
          pwHash,
          role,
          name || email.split('@')[0],
          createdAt
        ]
      );

      const user = {
        id,
        email,
        role,
        name: name || email.split('@')[0],
        created_at: createdAt
      };

      const tokens = generateTokens(user);

      await logAudit(
        id,
        'CREATE',
        'USER',
        id,
        `Registered account ${email}`
      );

      res.status(201).json({
        user,
        ...tokens
      });

    } catch (err: any) {
      res.status(400).json({
        error: err.errors
          ? err.errors[0].message
          : err.message
      });
    }
  });

  // ------------------------------------------
  // LOGIN
  // ------------------------------------------

  const loginSchema = z.object({
    email: z.string().email(),
    password: z.string(),
  });

  app.post('/api/auth/login', async (req, res): Promise<void> => {
    try {
      const {
        email,
        password
      } = loginSchema.parse(req.body);

      const user = await dbGet<User & {
        password_hash: string
      }>(
        'SELECT * FROM users WHERE email = ?',
        [email]
      );

      if (
        !user ||
        !comparePassword(password, user.password_hash)
      ) {
        res.status(401).json({
          error: 'Invalid email or password'
        });
        return;
      }

      const userInfo = {
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
        created_at: user.created_at,
      };

      const tokens = generateTokens(userInfo);

      await logAudit(
        user.id,
        'LOGIN',
        'USER',
        user.id,
        `User logged in ${email}`
      );

      res.json({
        user: userInfo,
        ...tokens
      });

    } catch (err: any) {
      res.status(400).json({
        error: err.errors
          ? err.errors[0].message
          : err.message
      });
    }
  });

  // ------------------------------------------
  // CURRENT USER
  // ------------------------------------------

  app.get(
    '/api/auth/me',
    authenticateToken,
    (req: AuthRequest, res: Response) => {
      res.json({
        user: req.user
      });
    }
  );

  // ------------------------------------------
  // REFRESH TOKEN
  // ------------------------------------------

  app.post(
    '/api/auth/refresh',
    async (req, res): Promise<void> => {
      try {
        const {
          refreshToken
        } = req.body;

        if (!refreshToken) {
          res.status(401).json({
            error: 'Refresh token required'
          });
          return;
        }

        const decoded =
          jwt.verify(
            refreshToken,
            JWT_SECRET!,
            { algorithms: ['HS256'] }
          ) as any;

        if (decoded.type !== 'refresh') {
          throw new Error('Invalid token type');
        }

        const user = await dbGet<User>(
          `SELECT id, email, role, name, created_at
           FROM users
           WHERE id = ?`,
          [decoded.id]
        );

        if (!user) {
          res.status(401).json({
            error: 'User not found'
          });
          return;
        }

        const tokens = generateTokens(user);

        res.json(tokens);

      } catch {
        res.status(403).json({
          error: 'Invalid or expired refresh token'
        });
      }
    }
  );

  // ------------------------------------------
  // FORGOT PASSWORD
  // ------------------------------------------

  app.post(
    '/api/auth/forgot-password',
    async (req, res): Promise<void> => {
      try {
        const {
          email
        } = req.body;

        if (!email) {
          res.status(400).json({
            error: 'Email required'
          });
          return;
        }

        const user = await dbGet<User>(
          'SELECT id, email FROM users WHERE email = ?',
          [email]
        );

        if (!user) {
          res.json({
            message:
              'If that email exists, a reset token was generated'
          });
          return;
        }

        const resetToken = jwt.sign(
          {
            id: user.id,
            type: 'reset'
          },
          JWT_SECRET!,
          {
            expiresIn: '1h'
          }
        );

        await logAudit(
          user.id,
          'UPDATE',
          'USER',
          user.id,
          'Password reset token generated'
        );

        res.json({
          message: 'If that email exists, a reset token has been generated'
        });

      } catch (err: any) {
        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ------------------------------------------
  // RESET PASSWORD
  // ------------------------------------------

  app.post(
    '/api/auth/reset-password',
    async (req, res): Promise<void> => {
      try {
        const {
          resetToken,
          newPassword
        } = req.body;

        if (!resetToken || !newPassword) {
          res.status(400).json({
            error: 'Token and new password required'
          });
          return;
        }

        if (newPassword.length < 6) {
          res.status(400).json({
            error:
              'Password must be at least 6 characters'
          });
          return;
        }

        const decoded =
          jwt.verify(
            resetToken,
            JWT_SECRET!,
            { algorithms: ['HS256'] }
          ) as any;

        if (decoded.type !== 'reset') {
          throw new Error('Invalid token type');
        }

        const pwHash =
          hashPassword(newPassword);

        await dbRun(
          `UPDATE users
           SET password_hash = ?
           WHERE id = ?`,
          [
            pwHash,
            decoded.id
          ]
        );

        await logAudit(
          decoded.id,
          'UPDATE',
          'USER',
          decoded.id,
          'Password reset successfully'
        );

        res.json({
          message: 'Password updated successfully'
        });

      } catch {
        res.status(403).json({
          error:
            'Invalid or expired reset token'
        });
      }
    }
  );

  // ==========================================
  // DASHBOARD
  // ==========================================

  app.get(
    '/api/dashboard/stats',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {
        const userId = req.user!.id;
        const role = req.user!.role;
        const type = req.query.type as string;

        let expCountRow;

        if (role === 'admin') {

          let q =
            'SELECT COUNT(*) as total FROM experiments';

          const params: any[] = [];

          if (type) {
            q += ' WHERE type = ?';
            params.push(type);
          }

          expCountRow =
            await dbGet(q, params);

        } else {

          let q =
            `SELECT COUNT(DISTINCT e.id) as total
             FROM experiments e
             LEFT JOIN collaborators c
             ON e.id = c.experiment_id
             WHERE
             (e.owner_id = ? OR c.user_id = ?)`;

          const params: any[] = [
            userId,
            userId
          ];

          if (type) {
            q += ' AND e.type = ?';
            params.push(type);
          }

          expCountRow =
            await dbGet(q, params);
        }

        const totalExperiments =
          expCountRow?.total || 0;

        let analysesQuery = '';
        let analysesParams: any[] = [];

        if (type) {

          analysesQuery =
            `SELECT
              a.viability,
              a.data_json
             FROM analyses a
             JOIN experiments e
             ON a.experiment_id = e.id
             WHERE e.type = ?
             ORDER BY a.created_at DESC
             LIMIT 50`;

          analysesParams.push(type);

        } else {

          analysesQuery =
            `SELECT
              viability,
              data_json
             FROM analyses
             ORDER BY created_at DESC
             LIMIT 50`;
        }

        const analysesList =
          await dbQuery<Analysis>(
            analysesQuery,
            analysesParams
          );

        let totalViability = 0;
        let viabilityCount = 0;
        let flaggedCount = 0;
        let zFactorSum = 0;
        let zFactorCount = 0;
        let totalLiveCells = 0;
        let totalDeadCells = 0;

        analysesList.forEach(a => {

          if (
            a.viability !== null &&
            a.viability !== undefined
          ) {
            totalViability += a.viability;
            viabilityCount++;
          }

          try {

            const parsed =
              typeof a.data_json === 'string'
                ? JSON.parse(a.data_json)
                : a.data_json;

            if (parsed.stats?.outliersCount) {
              flaggedCount +=
                parsed.stats.outliersCount;
            }

            if (parsed.stats?.zFactor) {
              zFactorSum +=
                parsed.stats.zFactor;
              zFactorCount++;
            }

            if (parsed.summary) {

              if (
                typeof parsed.summary.totalLiveCells ===
                'number'
              ) {
                totalLiveCells +=
                  parsed.summary.totalLiveCells;
              }

              if (
                typeof parsed.summary.totalDeadCells ===
                'number'
              ) {
                totalDeadCells +=
                  parsed.summary.totalDeadCells;
              }
            }

          } catch { }
        });

        const avgViability =
          viabilityCount > 0
            ? Number(
              (
                totalViability /
                viabilityCount
              ).toFixed(1)
            )
            : 82.5;

        const avgZFactor =
          zFactorCount > 0
            ? Number(
              (
                zFactorSum /
                zFactorCount
              ).toFixed(2)
            )
            : 0.74;

        res.json({
          totalExperiments,
          avgViabilityPercent:
            avgViability,
          flaggedResultsCount:
            flaggedCount,
          avgZFactor,
          totalLiveCells,
          totalDeadCells,
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // AUDIT LOG
  // ==========================================

  app.get(
    '/api/audit',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        let logs;

        if (req.user!.role === 'admin') {

          logs = await dbQuery(
            `SELECT
              a.*,
              u.email as user_email
             FROM audit_log a
             LEFT JOIN users u
             ON a.user_id = u.id
             ORDER BY a.timestamp DESC
             LIMIT 100`
          );

        } else {

          logs = await dbQuery(
            `SELECT
              a.*,
              u.email as user_email
             FROM audit_log a
             LEFT JOIN users u
             ON a.user_id = u.id
             WHERE a.user_id = ?
             ORDER BY a.timestamp DESC
             LIMIT 50`,
            [req.user!.id]
          );
        }

        res.json({
          logs
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // EXPERIMENTS
  // ==========================================

  app.get(
    '/api/experiments',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const userId = req.user!.id;
        const role = req.user!.role;
        const typeFilter =
          req.query.type as string;

        let sql = '';
        let params: any[] = [];

        if (role === 'admin') {

          sql =
            `SELECT
              e.*,
              u.email as owner_email,
              (
                SELECT COUNT(*)
                FROM collaborators
                WHERE experiment_id = e.id
              ) as collaborators_count
             FROM experiments e
             LEFT JOIN users u
             ON e.owner_id = u.id`;

          if (typeFilter) {
            sql += ' WHERE e.type = ?';
            params.push(typeFilter);
          }

        } else {

          sql =
            `SELECT DISTINCT
              e.*,
              u.email as owner_email,
              (
                SELECT COUNT(*)
                FROM collaborators
                WHERE experiment_id = e.id
              ) as collaborators_count
             FROM experiments e
             LEFT JOIN users u
             ON e.owner_id = u.id
             LEFT JOIN collaborators c
             ON e.id = c.experiment_id
             WHERE
             (e.owner_id = ? OR c.user_id = ?)`;

          params = [
            userId,
            userId
          ];

          if (typeFilter) {
            sql += ' AND e.type = ?';
            params.push(typeFilter);
          }
        }

        sql +=
          ' ORDER BY e.updated_at DESC';

        const experiments =
          await dbQuery<Experiment>(
            sql,
            params
          );

        const results =
          await Promise.all(
            experiments.map(
              async exp => {

                const latestAnalysis =
                  await dbGet<Analysis>(
                    `SELECT *
                     FROM analyses
                     WHERE experiment_id = ?
                     ORDER BY version DESC
                     LIMIT 1`,
                    [exp.id]
                  );

                return {
                  ...exp,
                  latestAnalysis
                };
              }
            )
          );

        res.json({
          experiments: results
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // CREATE EXPERIMENT
  // ==========================================

  const experimentCreateSchema =
    z.object({
      title: z.string().min(1),
      description: z.string().optional(),
      type: z.enum([
        'mtt',
        'fluorescence'
      ]),
      cell_line: z.string().optional(),
      compound: z.string().optional(),
      principal_investigator:
        z.string().optional(),
      status: z.enum([
        'Draft',
        'In Progress',
        'Completed',
        'Archived'
      ]).optional(),
      num_concentrations:
        z.number().optional(),
      num_replicates:
        z.number().optional(),
    });

  app.post(
    '/api/experiments',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const {
          title,
          description,
          type,
          cell_line,
          compound,
          principal_investigator,
          status,
          num_concentrations,
          num_replicates,
        } =
          experimentCreateSchema.parse(
            req.body
          );

        const userId =
          req.user!.id;

        const expId =
          'exp_' +
          Math.random()
            .toString(36)
            .substring(2, 11) +
          Date.now();

        const now =
          new Date().toISOString();

        await dbRun(
          `INSERT INTO experiments (
            id,
            owner_id,
            title,
            description,
            type,
            status,
            cell_line,
            compound,
            principal_investigator,
            num_concentrations,
            num_replicates,
            created_at,
            updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            expId,
            userId,
            title,
            description || '',
            type,
            status || 'In Progress',
            cell_line ||
            (type === 'mtt'
              ? 'HeLa'
              : 'U87-MG'),
            compound ||
            (type === 'mtt'
              ? 'Doxorubicin'
              : 'Calcein-AM / PI'),
            principal_investigator ||
            'Dr. S. Samyuktha',
            num_concentrations || 8,
            num_replicates || 3,
            now,
            now
          ]
        );

        const analysisId =
          'anl_' +
          Math.random()
            .toString(36)
            .substring(2, 11) +
          Date.now();

        const defaultData =
          type === 'mtt'
            ? {
              plateFormat: 96,
              blankAbsorbanceMean: 0.05,
              controlAbsorbanceMean: 0.8,
              wells: []
            }
            : {
              images: [],
              summary: {
                totalImages: 0,
                avgViabilityPercent: 0,
                totalLiveCells: 0,
                totalDeadCells: 0
              }
            };

        await dbRun(
          `INSERT INTO analyses
          (
            id,
            experiment_id,
            owner_id,
            version,
            data_json,
            status,
            created_at
          )
          VALUES (?, ?, ?, 1, ?, ?, ?)`,
          [
            analysisId,
            expId,
            userId,
            JSON.stringify(defaultData),
            'draft',
            now
          ]
        );

        await logAudit(
          userId,
          'CREATE',
          'EXPERIMENT',
          expId,
          `Created ${type.toUpperCase()} experiment: ${title}`
        );

        res.status(201).json({
          id: expId,
          title,
          type,
          cell_line:
            cell_line ||
            (type === 'mtt'
              ? 'HeLa'
              : 'U87-MG'),
          compound:
            compound ||
            (type === 'mtt'
              ? 'Doxorubicin'
              : 'Calcein-AM / PI'),
          principal_investigator:
            principal_investigator ||
            'Dr. S. Samyuktha',
          status:
            status || 'In Progress',
          num_concentrations:
            num_concentrations || 8,
          num_replicates:
            num_replicates || 3,
          owner_id: userId,
          created_at: now,
          updated_at: now,
        });

      } catch (err: any) {

        res.status(400).json({
          error: err.errors
            ? err.errors[0].message
            : err.message
        });
      }
    }
  );

  // ==========================================
  // UPDATE EXPERIMENT
  // ==========================================

  app.put(
    '/api/experiments/:id',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const expId =
          req.params.id;

        const userId =
          req.user!.id;

        const role =
          req.user!.role;

        const access =
          await checkExperimentAccess(
            expId,
            userId,
            role,
            'edit'
          );

        if (!access.hasAccess) {
          res.status(403).json({
            error:
              'Insufficient permissions to update experiment'
          });
          return;
        }

        const updateSchema = z.object({
          title: z.string().min(1).max(200).optional(),
          description: z.string().max(2000).optional(),
          status: z.enum(['Draft', 'In Progress', 'Completed', 'Archived']).optional(),
          cell_line: z.string().max(120).optional(),
          compound: z.string().max(120).optional(),
          principal_investigator: z.string().max(120).optional(),
        });

        const parsed = updateSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload' });
          return;
        }

        const {
          title,
          description,
          status,
          cell_line,
          compound,
          principal_investigator
        } = parsed.data;

        const now =
          new Date().toISOString();

        if (title) {
          await dbRun(
            `UPDATE experiments
             SET title = ?, updated_at = ?
             WHERE id = ?`,
            [
              title,
              now,
              expId
            ]
          );
        }

        if (description !== undefined) {
          await dbRun(
            `UPDATE experiments
             SET description = ?, updated_at = ?
             WHERE id = ?`,
            [
              description,
              now,
              expId
            ]
          );
        }

        if (status) {
          await dbRun(
            `UPDATE experiments
             SET status = ?, updated_at = ?
             WHERE id = ?`,
            [
              status,
              now,
              expId
            ]
          );
        }

        if (cell_line !== undefined) {
          await dbRun(
            `UPDATE experiments
             SET cell_line = ?, updated_at = ?
             WHERE id = ?`,
            [
              cell_line,
              now,
              expId
            ]
          );
        }

        if (compound !== undefined) {
          await dbRun(
            `UPDATE experiments
             SET compound = ?, updated_at = ?
             WHERE id = ?`,
            [
              compound,
              now,
              expId
            ]
          );
        }

        if (
          principal_investigator !==
          undefined
        ) {
          await dbRun(
            `UPDATE experiments
             SET principal_investigator = ?,
                 updated_at = ?
             WHERE id = ?`,
            [
              principal_investigator,
              now,
              expId
            ]
          );
        }

        await logAudit(
          userId,
          'UPDATE',
          'EXPERIMENT',
          expId,
          `Updated experiment ${expId} parameters`
        );

        res.json({
          success: true,
          updated_at: now
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // GET SINGLE EXPERIMENT
  // ==========================================

  app.get(
    '/api/experiments/:id',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const expId =
          req.params.id;

        const userId =
          req.user!.id;

        const role =
          req.user!.role;

        const access =
          await checkExperimentAccess(
            expId,
            userId,
            role,
            'view'
          );

        if (!access.hasAccess) {
          res.status(403).json({
            error:
              'You do not have permission to view this experiment'
          });
          return;
        }

        const experiment =
          await dbGet<Experiment>(
            `SELECT
              e.*,
              u.email as owner_email
             FROM experiments e
             LEFT JOIN users u
             ON e.owner_id = u.id
             WHERE e.id = ?`,
            [expId]
          );

        if (!experiment) {
          res.status(404).json({
            error: 'Experiment not found'
          });
          return;
        }

        const analyses =
          await dbQuery<Analysis>(
            `SELECT *
             FROM analyses
             WHERE experiment_id = ?
             ORDER BY version DESC`,
            [expId]
          );

        const parsedAnalyses =
          analyses.map(a => ({
            ...a,
            data_json:
              typeof a.data_json ===
                'string'
                ? JSON.parse(a.data_json)
                : a.data_json,
          }));

        const collaborators =
          await dbQuery(
            `SELECT
              c.*,
              u.email as user_email
             FROM collaborators c
             JOIN users u
             ON c.user_id = u.id
             WHERE c.experiment_id = ?`,
            [expId]
          );

        const comments =
          await dbQuery(
            `SELECT *
             FROM comments
             WHERE experiment_id = ?
             ORDER BY created_at ASC`,
            [expId]
          );

        res.json({
          experiment,
          access,
          analyses: parsedAnalyses,
          latestAnalysis:
            parsedAnalyses[0] || null,
          collaborators,
          comments,
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // DELETE EXPERIMENT
  // ==========================================

  app.delete(
    '/api/experiments/:id',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const expId =
          req.params.id;

        const userId =
          req.user!.id;

        const role =
          req.user!.role;

        const access =
          await checkExperimentAccess(
            expId,
            userId,
            role,
            'edit'
          );

        if (
          !access.isOwner &&
          role !== 'admin'
        ) {
          res.status(403).json({
            error:
              'Only the experiment owner or admin can delete an experiment'
          });
          return;
        }

        await dbRun(
          'DELETE FROM comments WHERE experiment_id = ?',
          [expId]
        );

        await dbRun(
          'DELETE FROM collaborators WHERE experiment_id = ?',
          [expId]
        );

        await dbRun(
          `DELETE FROM wells
           WHERE analysis_id IN
           (
             SELECT id
             FROM analyses
             WHERE experiment_id = ?
           )`,
          [expId]
        );

        await dbRun(
          'DELETE FROM analyses WHERE experiment_id = ?',
          [expId]
        );

        await dbRun(
          'DELETE FROM experiments WHERE id = ?',
          [expId]
        );

        await logAudit(
          userId,
          'DELETE',
          'EXPERIMENT',
          expId,
          `Deleted experiment ${expId}`
        );

        res.json({
          message:
            'Experiment deleted successfully'
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // MTT ANALYSIS
  // ==========================================

  app.post(
    '/api/mtt/analyze',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const {
          wells,
          plateFormat,
          concentrationUnit
        } = req.body;

        if (!Array.isArray(wells)) {
          res.status(400).json({
            error:
              'wells must be an array of well objects'
          });
          return;
        }

        const result =
          analyzeMttPlate(
            wells as WellData[],
            plateFormat || 96,
            typeof concentrationUnit === 'string' ? concentrationUnit : undefined
          );

        res.json({
          result
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // SAVE MTT
  // ==========================================

  app.post(
    '/api/mtt/save',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const {
          experiment_id,
          data
        } = req.body;

        if (!experiment_id || typeof experiment_id !== 'string' || !data || !Array.isArray(data.wells)) {
          res.status(400).json({ error: 'Valid experiment_id and data.wells array are required' });
          return;
        }

        const userId =
          req.user!.id;

        const role =
          req.user!.role;

        const access =
          await checkExperimentAccess(
            experiment_id,
            userId,
            role,
            'edit'
          );

        if (!access.hasAccess) {
          res.status(403).json({
            error:
              'Insufficient edit permissions for this experiment'
          });
          return;
        }

        const analyzedResult =
          analyzeMttPlate(
            data.wells,
            data.plateFormat || 96,
            typeof data.concentrationUnit === 'string' ? data.concentrationUnit : undefined
          );

        const maxVerRow =
          await dbGet<{
            max_ver: number
          }>(
            `SELECT MAX(version) as max_ver
             FROM analyses
             WHERE experiment_id = ?`,
            [experiment_id]
          );

        const newVersion =
          (maxVerRow?.max_ver || 0) + 1;

        const analysisId =
          'anl_' +
          Math.random()
            .toString(36)
            .substring(2, 11) +
          Date.now();

        const now =
          new Date().toISOString();

        const firstTreatedGroup = analyzedResult.stats
          ?.groupStats
          .find(
            g =>
              g.concentration > 0
          );

        await dbRun(
          `INSERT INTO analyses
          (
            id,
            experiment_id,
            owner_id,
            version,
            data_json,
            viability,
            ic50,
            status,
            created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', ?)`,
          [
            analysisId,
            experiment_id,
            userId,
            newVersion,
            JSON.stringify(
              analyzedResult
            ),
            firstTreatedGroup?.meanViability ?? null,
            analyzedResult
              .ic50Result
              ?.ic50 ?? null,
            now,
          ]
        );

        for (
          const w of analyzedResult.wells
        ) {

          const wellId =
            'wel_' +
            Math.random()
              .toString(36)
              .substring(2, 11);

          await dbRun(
            `INSERT INTO wells
            (
              id,
              analysis_id,
              row,
              col,
              value,
              flag,
              flag_reason
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              wellId,
              analysisId,
              w.row,
              w.col,
              w.rawAbsorbance,
              w.isFlagged ? 1 : 0,
              w.flagReason || ''
            ]
          );
        }

        await dbRun(
          `UPDATE experiments
           SET updated_at = ?
           WHERE id = ?`,
          [
            now,
            experiment_id
          ]
        );

        await logAudit(
          userId,
          'UPDATE',
          'ANALYSIS',
          analysisId,
          `Saved MTT analysis version ${newVersion}`
        );

        res.status(201).json({
          analysisId,
          version: newVersion,
          analyzedResult
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // MTT TEMPLATES
  // ==========================================

  app.get(
    '/api/mtt/templates',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const templates =
          req.user!.role === 'admin'
            ? await dbQuery(
                `SELECT *
                 FROM plate_templates
                 ORDER BY created_at DESC`
              )
            : await dbQuery(
                `SELECT *
                 FROM plate_templates
                 WHERE owner_id = ?
                 ORDER BY created_at DESC`,
                [req.user!.id]
              );

        const parsed =
          templates.map(t => ({
            ...t,
            layout:
              JSON.parse(
                t.layout_json
              ),
          }));

        res.json({
          templates: parsed
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  app.post(
    '/api/mtt/templates',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const templateSchema = z.object({
          name: z.string().min(1).max(120),
          description: z.string().max(500).optional(),
          format: z.number().int().refine(v => v === 96 || v === 384, 'Format must be 96 or 384').optional(),
          layout: z.union([z.record(z.string(), z.any()), z.array(z.any())]),
        });

        const parsedTpl = templateSchema.safeParse(req.body);
        if (!parsedTpl.success) {
          res.status(400).json({ error: parsedTpl.error.issues[0]?.message || 'Invalid template payload' });
          return;
        }

        const {
          name,
          description,
          format,
          layout
        } = parsedTpl.data;

        const id =
          'tpl_' +
          Math.random()
            .toString(36)
            .substring(2, 11);

        const now =
          new Date().toISOString();

        await dbRun(
          `INSERT INTO plate_templates
          (
            id,
            owner_id,
            name,
            description,
            format,
            layout_json,
            created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            req.user!.id,
            name,
            description || '',
            format || 96,
            JSON.stringify(layout),
            now
          ]
        );

        res.status(201).json({
          id,
          name,
          format,
          layout
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // FLUORESCENCE SAVE
  // ==========================================

  app.post(
    '/api/fluorescence/save',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const {
          experiment_id,
          data
        } = req.body;

        if (!experiment_id || typeof experiment_id !== 'string' || !data || typeof data !== 'object' || Array.isArray(data)) {
          res.status(400).json({ error: 'Valid experiment_id and fluorescence data object are required' });
          return;
        }

        const userId =
          req.user!.id;

        const role =
          req.user!.role;

        const access =
          await checkExperimentAccess(
            experiment_id,
            userId,
            role,
            'edit'
          );

        if (!access.hasAccess) {
          res.status(403).json({
            error:
              'Insufficient permissions'
          });
          return;
        }

        const maxVerRow =
          await dbGet<{
            max_ver: number
          }>(
            `SELECT MAX(version) as max_ver
             FROM analyses
             WHERE experiment_id = ?`,
            [experiment_id]
          );

        const newVersion =
          (maxVerRow?.max_ver || 0) + 1;

        const analysisId =
          'anl_' +
          Math.random()
            .toString(36)
            .substring(2, 11) +
          Date.now();

        const now =
          new Date().toISOString();

        const imgs = Array.isArray(data.images) ? data.images : [];
        const yoloCount = imgs.filter((i: any) => i?.analysisMethod === 'yolo').length;
        const fallbackCount = imgs.filter((i: any) => i?.analysisMethod === 'channel_fallback').length;
        const summaryMethod =
          yoloCount > 0 && fallbackCount > 0
            ? 'mixed'
            : yoloCount > 0
            ? 'yolo'
            : fallbackCount > 0
            ? 'channel_fallback'
            : data.summary?.analysisMethod;

        const enrichedData = {
          ...data,
          summary: {
            ...(data.summary || {}),
            totalImages: data.summary?.totalImages ?? imgs.length,
            avgViabilityPercent:
              typeof data.summary?.avgViabilityPercent === 'number'
                ? data.summary.avgViabilityPercent
                : 0,
            totalLiveCells: data.summary?.totalLiveCells ?? 0,
            totalDeadCells: data.summary?.totalDeadCells ?? 0,
            ...(summaryMethod ? { analysisMethod: summaryMethod } : {}),
            yoloImagesCount: yoloCount,
            fallbackImagesCount: fallbackCount,
          },
        };

        await dbRun(
          `INSERT INTO analyses
          (
            id,
            experiment_id,
            owner_id,
            version,
            data_json,
            viability,
            status,
            created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, 'completed', ?)`,
          [
            analysisId,
            experiment_id,
            userId,
            newVersion,
            JSON.stringify(enrichedData),
            typeof enrichedData.summary.avgViabilityPercent === 'number'
              ? enrichedData.summary.avgViabilityPercent
              : null,
            now,
          ]
        );

        await dbRun(
          `UPDATE experiments
           SET updated_at = ?
           WHERE id = ?`,
          [
            now,
            experiment_id
          ]
        );

        await logAudit(
          userId,
          'UPDATE',
          'ANALYSIS',
          analysisId,
          `Saved fluorescence analysis v${newVersion}`
        );

        res.status(201).json({
          analysisId,
          version: newVersion
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // REPORT SHARING
  // ==========================================

  app.get(
    '/api/reports/share/:id',
    async (
      req,
      res
    ): Promise<void> => {

      try {

        const expId =
          req.params.id;

        const experiment =
          await dbGet<Experiment>(
            `SELECT
              e.*,
              COALESCE(u.name, 'Lead Researcher') as owner_email
             FROM experiments e
             LEFT JOIN users u
             ON e.owner_id = u.id
             WHERE e.id = ?`,
            [expId]
          );

        if (!experiment) {
          res.status(404).json({
            error: 'Report not found'
          });
          return;
        }

        const latestAnalysis =
          await dbGet<Analysis>(
            `SELECT *
             FROM analyses
             WHERE experiment_id = ?
             ORDER BY version DESC
             LIMIT 1`,
            [expId]
          );

        if (latestAnalysis) {

          latestAnalysis.data_json =
            typeof latestAnalysis.data_json ===
              'string'
              ? JSON.parse(
                latestAnalysis.data_json
              )
              : latestAnalysis.data_json;
        }

        res.json({
          experiment,
          analysis:
            latestAnalysis,
          readOnly: true
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // COLLABORATORS
  // ==========================================

  app.post(
    '/api/experiments/:id/collaborators',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const expId =
          req.params.id;

        const {
          email,
          permission
        } = req.body;

        const access =
          await checkExperimentAccess(
            expId,
            req.user!.id,
            req.user!.role,
            'edit'
          );

        if (
          !access.isOwner &&
          req.user!.role !== 'admin'
        ) {
          res.status(403).json({
            error:
              'Only owner can invite collaborators'
          });
          return;
        }

        const targetUser =
          await dbGet<User>(
            `SELECT id, email
             FROM users
             WHERE email = ?`,
            [email]
          );

        if (!targetUser) {
          res.status(404).json({
            error:
              `User with email ${email} not found`
          });
          return;
        }

        await dbRun(
          `INSERT INTO collaborators
          (
            experiment_id,
            user_id,
            permission
          )
          VALUES (?, ?, ?)
          ON CONFLICT (experiment_id, user_id)
          DO UPDATE SET permission = EXCLUDED.permission`,
          [
            expId,
            targetUser.id,
            permission || 'view'
          ]
        );

        await logAudit(
          req.user!.id,
          'CREATE',
          'COLLABORATOR',
          expId,
          `Added ${email} as ${permission}`
        );

        res.status(201).json({
          message:
            'Collaborator added successfully',
          user: targetUser,
          permission
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // REMOVE COLLABORATOR
  // ==========================================

  app.delete(
    '/api/experiments/:id/collaborators/:targetUserId',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const expId =
          req.params.id;

        const targetUserId =
          req.params.targetUserId;

        const access =
          await checkExperimentAccess(
            expId,
            req.user!.id,
            req.user!.role,
            'edit'
          );

        if (
          !access.isOwner &&
          req.user!.role !== 'admin'
        ) {
          res.status(403).json({
            error:
              'Only owner can remove collaborators'
          });
          return;
        }

        await dbRun(
          `DELETE FROM collaborators
           WHERE experiment_id = ?
           AND user_id = ?`,
          [
            expId,
            targetUserId
          ]
        );

        await logAudit(
          req.user!.id,
          'DELETE',
          'COLLABORATOR',
          expId,
          `Removed collaborator ${targetUserId}`
        );

        res.json({
          message:
            'Collaborator removed'
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // COMMENTS
  // ==========================================

  app.post(
    '/api/experiments/:id/comments',
    authenticateToken,
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      try {

        const expId =
          req.params.id;

        const {
          content
        } = req.body;

        if (
          typeof content !== 'string' ||
          !content.trim() ||
          content.trim().length > 2000
        ) {
          res.status(400).json({
            error:
              'Comment content must be a non-empty string up to 2000 characters'
          });
          return;
        }

        const access =
          await checkExperimentAccess(
            expId,
            req.user!.id,
            req.user!.role,
            'view'
          );

        if (!access.hasAccess) {
          res.status(403).json({
            error:
              'No access to experiment'
          });
          return;
        }

        const id =
          'cmt_' +
          Math.random()
            .toString(36)
            .substring(2, 11) +
          Date.now();

        const createdAt =
          new Date().toISOString();

        await dbRun(
          `INSERT INTO comments
          (
            id,
            experiment_id,
            user_id,
            user_email,
            content,
            created_at
          )
          VALUES (?, ?, ?, ?, ?, ?)`,
          [
            id,
            expId,
            req.user!.id,
            req.user!.email,
            content.trim(),
            createdAt
          ]
        );

        res.status(201).json({
          id,
          experiment_id: expId,
          user_id: req.user!.id,
          user_email: req.user!.email,
          content: content.trim(),
          created_at: createdAt
        });

      } catch (err: any) {

        res.status(500).json({
          error: err.message
        });
      }
    }
  );

  // ==========================================
  // IMAGE UPLOAD CONFIGURATION
  // ==========================================

  const upload =
    multer({
      storage:
        multer.memoryStorage(),

      fileFilter:
        (_, file, cb) => {

          const allowedExt = [
            '.png',
            '.jpg',
            '.jpeg',
            '.tiff',
            '.tif',
            '.webp'
          ];

          const rawName = file.originalname || '';
          if (rawName.includes('..') || rawName.includes('/') || rawName.includes('\\') || rawName.includes('\0')) {
            cb(null, false);
            return;
          }

          const ext =
            path.extname(rawName).toLowerCase();

          cb(null, allowedExt.includes(ext));
        },

      limits: {
        fileSize:
          50 * 1024 * 1024
      }
    });

  // ==========================================
  // YOLO FLUORESCENCE IMAGE ANALYSIS
  // ==========================================

  app.post(
    '/api/fluorescence/analyze',
    authenticateToken,
    (req: AuthRequest, res: Response, next) => {
      upload.single('image')(req, res, (err: any) => {
        if (err) {
          res.status(400).json({ error: 'Invalid image upload request' });
          return;
        }
        next();
      });
    },
    async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {

      console.log(
        '[YOLO] Entered fluorescence analysis endpoint'
      );

      let tempImagePath: string | null = null;

      try {

        // --------------------------------------
        // CHECK UPLOADED FILE
        // --------------------------------------

        if (!req.file) {

          console.log(
            '[YOLO] No image uploaded'
          );

          res.status(400).json({
            error:
              'No image file uploaded or invalid file format'
          });

          return;
        }

        console.log(
          '[YOLO] Uploaded file:',
          req.file.originalname
        );

        console.log(
          '[YOLO] MIME:',
          req.file.mimetype
        );

        console.log(
          '[YOLO] Size:',
          req.file.size
        );

        // --------------------------------------
        // VALIDATE EXTENSION
        // --------------------------------------

        const allowedExt = [
          '.png',
          '.jpg',
          '.jpeg',
          '.tiff',
          '.tif',
          '.webp'
        ];

        const ext =
          path.extname(
            req.file.originalname
          ).toLowerCase();

        if (!allowedExt.includes(ext)) {

          res.status(400).json({
            error:
              'Invalid file type. Only PNG, JPG, JPEG, TIFF, TIF and WEBP are allowed.'
          });

          return;
        }

        const buf = req.file.buffer;
        const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
        const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
        const isTiff = buf.length >= 4 && ((buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) || (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a));
        const isWebp = buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';

        if (!isPng && !isJpeg && !isTiff && !isWebp) {
          res.status(400).json({
            error: 'Invalid image file signature.'
          });
          return;
        }

        // --------------------------------------
        // CREATE TEMP IMAGE FILE
        // --------------------------------------

        const tempDir =
          path.join(
            os.tmpdir(),
            'cellviz'
          );

        if (!fs.existsSync(tempDir)) {
          fs.mkdirSync(
            tempDir,
            {
              recursive: true
            }
          );
        }

        const safeName =
          `cellviz_${Date.now()}_${Math.random()
            .toString(36)
            .substring(2, 8)}${ext}`;

        tempImagePath =
          path.join(
            tempDir,
            safeName
          );

        fs.writeFileSync(
          tempImagePath,
          req.file.buffer
        );

        console.log(
          '[YOLO] Temporary image:',
          tempImagePath
        );

        // --------------------------------------
        // LOCATE PYTHON
        // --------------------------------------

        const pythonPath =
          process.platform === 'win32'
            ? path.join(
              process.cwd(),
              '.venv',
              'Scripts',
              'python.exe'
            )
            : path.join(
              process.cwd(),
              '.venv',
              'bin',
              'python'
            );

        const fallbackPython =
          process.platform === 'win32'
            ? 'python'
            : 'python3';

        const pythonExists =
          fs.existsSync(
            pythonPath
          );

        const pythonExecutable =
          pythonExists
            ? pythonPath
            : fallbackPython;

        console.log(
          '[YOLO] Python executable:',
          pythonExecutable
        );

        // --------------------------------------
        // LOCATE YOLO SCRIPT & MODEL (OPTIONAL FALLBACK TO MULTI-CHANNEL ENGINE)
        // --------------------------------------

        const yoloScript =
          path.join(
            process.cwd(),
            'scripts',
            'yolo_detect.py'
          );

        const modelPath =
          path.join(
            process.cwd(),
            'models',
            'best.pt'
          );

        let result: any = null;
        let yoloFailureReason: string | null = null;

        if (fs.existsSync(yoloScript) && fs.existsSync(modelPath)) {
          try {
            console.log('[YOLO] Starting inference...');

            const {
              stdout,
              stderr
            } = await execFileAsync(
              pythonExecutable,
              [
                yoloScript,
                tempImagePath
              ],
              {
                cwd: process.cwd(),
                windowsHide: true,
                maxBuffer:
                  50 * 1024 * 1024,
                env: {
                  ...process.env,
                  CELLVIZ_MODEL_PATH:
                    modelPath
                }
              }
            );

            if (stderr) {
              console.log('[YOLO] Python stderr:', stderr);
            }

            const outputLines =
              stdout
                .split(/\r?\n/)
                .map(line => line.trim())
                .filter(Boolean);

            for (
              let i = outputLines.length - 1;
              i >= 0;
              i--
            ) {
              try {
                const parsed = JSON.parse(outputLines[i]);
                if (parsed && typeof parsed === 'object') {
                  result = parsed;
                  break;
                }
              } catch {
                // Not JSON; continue
              }
            }

            if (!result) {
              const trimmed = stdout.trim();
              const firstBrace = trimmed.indexOf('{');
              const lastBrace = trimmed.lastIndexOf('}');
              if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
                try {
                  result = JSON.parse(trimmed.substring(firstBrace, lastBrace + 1));
                } catch { }
              }
            }

            if (result && result.success === false) {
              yoloFailureReason = result.error || 'YOLO reported inference failure';
              console.warn('[YOLO] Model reported error, switching to fallback channel analysis:', yoloFailureReason);
              result = null;
            }
          } catch (yoloErr: any) {
            yoloFailureReason = yoloErr?.message || 'YOLO execution failed';
            console.warn('[YOLO] Inference unavailable, switching to fallback channel analysis:', yoloFailureReason);
            result = null;
          }
        } else {
          yoloFailureReason = !fs.existsSync(modelPath)
            ? 'YOLO weights file models/best.pt not found'
            : 'YOLO inference script scripts/yolo_detect.py not found';
        }

        // --------------------------------------
        // PARSE BODY FOR ROI AND THRESHOLDS
        // --------------------------------------

        let roi: any = undefined;
        if (req.body.roi) {
          try {
            roi = JSON.parse(req.body.roi);
          } catch (e) {
            console.warn('[YOLO] Failed to parse ROI from body:', e);
          }
        }

        let thresholdsOverride: any = undefined;
        if (req.body.thresholds) {
          try {
            thresholdsOverride = JSON.parse(req.body.thresholds);
          } catch (e) {
            console.warn('[YOLO] Failed to parse thresholds from body:', e);
          }
        }

        // --------------------------------------
        // RUN MULTI-CHANNEL INTENSITY ANALYSIS
        // --------------------------------------

        let channels: any[] = [];
        let channelCounts: any = null;
        let finalRoi: any = roi;

        let jimpWidth: number | null = null;
        let jimpHeight: number | null = null;

        try {
          console.log('[YOLO] Decoding image with Jimp for multi-channel analysis...');
          const jimpImg = await Jimp.read(req.file.buffer);
          jimpWidth = jimpImg.bitmap.width;
          jimpHeight = jimpImg.bitmap.height;
          console.log('[YOLO] Jimp decode success:', jimpWidth, 'x', jimpHeight);
          
          const channelResult = analyzeFluorescenceChannels(
            {
              width: jimpImg.bitmap.width,
              height: jimpImg.bitmap.height,
              data: jimpImg.bitmap.data,
            },
            roi,
            thresholdsOverride
          );

          channels = channelResult.channels;
          channelCounts = channelResult.counts;
          finalRoi = channelResult.roi;

          console.log('[YOLO] Multi-channel analysis complete.');
        } catch (jimpError: any) {
          console.error('[YOLO] Jimp decoding or channel analysis failed:', jimpError);
        }

        if (!result && !channelCounts) {
          res.status(400).json({
            error: 'Unable to decode or analyze the uploaded image.'
          });
          return;
        }

        // --------------------------------------
        // NORMALIZE CELL COUNTS (YOLO AUTHORITATIVE VS FALLBACK CHANNEL ANALYSIS)
        // --------------------------------------

        const isYoloSuccess = Boolean(result && result.success === true);
        const analysisMethod: 'yolo' | 'channel_fallback' = isYoloSuccess ? 'yolo' : 'channel_fallback';
        const analysisMethodLabel = isYoloSuccess
          ? 'YOLO Object Detection (models/best.pt: Class 0=live, Class 1=dead)'
          : 'Fallback Multi-Channel Intensity Analysis (Non-YOLO)';

        const fallbackWarning = !isYoloSuccess
          ? `YOLO inference did not succeed (${yoloFailureReason || 'model unavailable'}). Counts were generated using Fallback Multi-Channel Intensity Analysis and must NOT be interpreted as YOLO object detections.`
          : undefined;

        const liveCells = isYoloSuccess
          ? Number(result?.counts?.liveCells ?? result?.liveCells ?? 0)
          : Number(channelCounts?.liveCells ?? 0);

        const deadCells = isYoloSuccess
          ? Number(result?.counts?.deadCells ?? result?.deadCells ?? 0)
          : Number(channelCounts?.deadCells ?? 0);

        const totalCells = isYoloSuccess
          ? Number(result?.counts?.totalCells ?? result?.totalCells ?? liveCells + deadCells)
          : Number(channelCounts?.totalCells ?? liveCells + deadCells);

        const classifiedSum = liveCells + deadCells;
        const viabilityPercent =
          classifiedSum > 0
            ? Number(((liveCells / classifiedSum) * 100).toFixed(2))
            : totalCells > 0
            ? Number(((liveCells / totalCells) * 100).toFixed(2))
            : 0;

        const cytotoxicityPercent =
          Number((100 - viabilityPercent).toFixed(2));

        // --------------------------------------
        // BUILD FINAL CELLVIZ RESPONSE
        // --------------------------------------

        const FIELD_OF_VIEW_AREA_MM2 = 1.08;
        const liveCellDensityPerMm2 = Number((liveCells / FIELD_OF_VIEW_AREA_MM2).toFixed(1));

        const finalResult = {

          success: true,

          analysisMethod,

          analysisMethodLabel,

          ...(fallbackWarning ? { fallbackWarning } : {}),

          ...(yoloFailureReason ? { yoloError: yoloFailureReason } : {}),

          confidenceStats: isYoloSuccess ? (result?.confidenceStats || null) : null,

          counts: {
            liveCells,
            deadCells,
            totalCells,
            viabilityPercent,
            cytotoxicityPercent,
            avgLiveIntensity: channelCounts?.avgLiveIntensity ?? 0,
            avgDeadIntensity: channelCounts?.avgDeadIntensity ?? 0,
            liveCellDensityPerMm2,
          },

          viabilityPercent,

          cytotoxicityPercent,

          channels: channels.length > 0 ? channels : [
            { channel: 'dapi', name: 'DAPI (Nuclei)', color: '#3b82f6', intensityMean: 0, threshold: thresholdsOverride?.dapi ?? 30 },
            { channel: 'calcein', name: 'Calcein-AM (Live)', color: '#22c55e', intensityMean: 0, threshold: thresholdsOverride?.calcein ?? 40 },
            { channel: 'pi', name: 'Propidium Iodide (Dead)', color: '#ef4444', intensityMean: 0, threshold: thresholdsOverride?.pi ?? 35 },
          ],

          roi: finalRoi || { centerX: 277, centerY: 277, radius: 250 },

          detections:
            isYoloSuccess && Array.isArray(result?.detections)
              ? result.detections
              : [],

          model: isYoloSuccess
            ? {
                type: 'YOLO',
                modelPath: 'models/best.pt',
                classes: {
                  0: 'live',
                  1: 'dead'
                },
                confidenceThreshold: result?.model?.confidenceThreshold,
                iouThreshold: result?.model?.iouThreshold,
              }
            : {
                type: 'Fallback Multi-Channel Intensity Analysis',
                modelPath: 'src/server/fluorescenceEngine.ts',
                classes: {
                  0: 'live (Calcein-AM channel)',
                  1: 'dead (PI channel)'
                }
              },

          source: {
            filename:
              req.file.originalname,
            width:
              result?.width ??
              result?.image?.width ??
              jimpWidth,
            height:
              result?.height ??
              result?.image?.height ??
              jimpHeight
          },

          processedAt:
            new Date().toISOString()
        };

        // --------------------------------------
        // LOG RESULT
        // --------------------------------------

        console.log(
          `[FLUORESCENCE] Method: ${analysisMethod} | Live: ${liveCells} | Dead: ${deadCells} | Total: ${totalCells} | Viability: ${viabilityPercent}%`
        );

        // --------------------------------------
        // AUDIT LOG
        // --------------------------------------

        await logAudit(
          req.user!.id,
          'CREATE',
          'ANALYSIS',
          'fluorescence_' +
          Date.now(),
          isYoloSuccess
            ? `YOLO fluorescence inference: ${liveCells} live (Class 0), ${deadCells} dead (Class 1)`
            : `Fallback channel fluorescence analysis (YOLO unavailable): ${liveCells} live est., ${deadCells} dead est.`
        );

        // --------------------------------------
        // SEND RESPONSE
        // --------------------------------------

        res.json(
          finalResult
        );

      } catch (err: any) {

        console.error(
          '[YOLO] Fluorescence analysis error:',
          err
        );

        res.status(500).json({
          success: false,
          error:
            err?.message ||
            String(err) ||
            'Unknown YOLO analysis error'
        });

      } finally {

        // --------------------------------------
        // DELETE TEMP IMAGE
        // --------------------------------------

        if (
          tempImagePath &&
          fs.existsSync(
            tempImagePath
          )
        ) {

          try {

            fs.unlinkSync(
              tempImagePath
            );

            console.log(
              '[YOLO] Temporary image deleted'
            );

          } catch (cleanupError) {

            console.warn(
              '[YOLO] Could not delete temporary image:',
              cleanupError
            );
          }
        }
      }
    }
  );

  // ==========================================
  // GLOBAL ERROR HANDLER
  // ==========================================

  app.use(
    (
      err: any,
      req: any,
      res: any,
      next: any
    ) => {

      console.error(
        '[DEBUG] Global Error Handler caught error:',
        err
      );

      const status = err.status || 500;
      res.status(status).json({
        error: status >= 500
          ? 'Internal server error'
          : (err.message || 'Request failed')
      });
    }
  );

  // ==========================================
  // STATIC ASSETS
  // ==========================================

  const distPath =
    path.join(
      process.cwd(),
      'dist'
    );

  app.use(
    express.static(
      distPath
    )
  );

  app.get(
    '*',
    (req, res) => {

      res.sendFile(
        path.join(
          distPath,
          'index.html'
        )
      );
    }
  );

  // ==========================================
  // START SERVER
  // ==========================================

  app.listen(
    PORT,
    '0.0.0.0',
    () => {

      console.log(
        `CellViz Pro server listening on http://0.0.0.0:${PORT}`
      );

      console.log(
        `[YOLO] Model: models/best.pt`
      );

      console.log(
        `[YOLO] Classes: 0=live, 1=dead`
      );

      console.log(
        `[YOLO] Python: .venv`
      );
    }
  );
}

// ==========================================
// SEED INITIAL DATA
// ==========================================

async function seedInitialData() {

  const admin =
    await dbGet(
      `SELECT id
       FROM users
       WHERE email = ?`,
      [
        'researcher@cellviz.org'
      ]
    );

  let adminId =
    admin?.id;

  if (!adminId) {

    adminId =
      'usr_demo_researcher_101';

    const pwHash =
      hashPassword(
        'cellviz2026'
      );

    const now =
      new Date().toISOString();

    await dbRun(
      `INSERT INTO users
      (
        id,
        email,
        password_hash,
        role,
        name,
        created_at
      )
      VALUES (?, ?, ?, ?, ?, ?)`,
      [
        adminId,
        'researcher@cellviz.org',
        pwHash,
        'researcher',
        'Dr. Elena Rostova',
        now
      ]
    );

    // ========================================
    // SAMPLE MTT EXPERIMENT
    // ========================================

    const mttExpId =
      'exp_mtt_sample_01';

    await dbRun(
      `INSERT INTO experiments
      (
        id,
        owner_id,
        title,
        description,
        type,
        created_at,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        mttExpId,
        adminId,
        'Doxorubicin IC50 Viability Assay (HeLa Line)',
        'Dose-response cytotoxicity study evaluating Doxorubicin treatment (0.01 - 100 uM) on HeLa cell line after 48h incubation.',
        'mtt',
        now,
        now,
      ]
    );

    // ========================================
    // SAMPLE 96-WELL DATA
    // ========================================

    const wellsArr:
      WellData[] = [];

    const rows = [
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
      'G',
      'H'
    ];

    const concentrations = [
      0,
      0.01,
      0.05,
      0.1,
      0.5,
      1.0,
      5.0,
      10.0,
      25.0,
      50.0,
      100.0
    ];

    for (
      let r = 0;
      r < 8;
      r++
    ) {

      for (
        let c = 0;
        c < 12;
        c++
      ) {

        const wellName =
          `${rows[r]}${c + 1}`;

        let type:
          WellData['type'] =
          'treatment';

        let conc = 0;

        let rawAbs = 0.85;

        if (c === 0) {

          type = 'blank';

          rawAbs =
            0.045 +
            (
              Math.random() *
              0.01 -
              0.005
            );

        } else if (c === 1) {

          type = 'control';

          conc = 0;

          rawAbs =
            0.82 +
            (
              Math.random() *
              0.04 -
              0.02
            );

        } else {

          conc =
            concentrations[c - 1] ||
            10;

          const simulatedViability =
            5 +
            95 /
            (
              1 +
              Math.pow(
                conc / 2.5,
                1.2
              )
            );

          rawAbs =
            0.045 +
            (
              0.78 *
              (
                simulatedViability /
                100
              )
            ) +
            (
              Math.random() *
              0.03 -
              0.015
            );
        }

        wellsArr.push({
          row: r,
          col: c,
          rowLabel: rows[r],
          colLabel:
            (c + 1).toString(),
          wellName,
          type,
          concentration: conc,
          unit: 'uM',
          rawAbsorbance:
            Number(
              rawAbs.toFixed(3)
            ),
        });
      }
    }

    const analyzedMtt =
      analyzeMttPlate(
        wellsArr,
        96
      );

    await dbRun(
      `INSERT INTO analyses
      (
        id,
        experiment_id,
        owner_id,
        version,
        data_json,
        viability,
        ic50,
        status,
        ai_summary,
        created_at
      )
      VALUES (?, ?, ?, 1, ?, ?, ?, 'completed', ?, ?)`,
      [
        'anl_mtt_sample_01',
        mttExpId,
        adminId,
        JSON.stringify(
          analyzedMtt
        ),
        52.4,
        2.48,
        `### Executive Summary & Cytotoxicity Assessment
The MTT cell viability assay for **"Doxorubicin IC50 Viability Assay (HeLa Line)"** demonstrates a clear dose-dependent cytotoxic response. Non-linear 4-parameter logistic (4-PL) curve fitting yields an **IC₅₀ of 2.48 µM** (95% CI: 2.12 – 2.91 µM) with an R² fit of 0.989.

### Assay Validation & Quality Control
Calculated Z'-factor is **0.78 (Excellent)**, establishing strong signal separation and low replicate noise. One replicate well (F7) was automatically flagged due to localized absorbance deviation (>2.5 SD).

### Statistical Significance
One-way ANOVA indicates significant treatment effect across concentrations (p < 0.001). Statistically significant cytotoxicity relative to control is observed starting at 0.5 µM (p < 0.01).`,
        now,
      ]
    );

    // ========================================
    // SAMPLE FLUORESCENCE EXPERIMENT
    // ========================================

    const fluoExpId =
      'exp_fluo_sample_02';

    await dbRun(
      `INSERT INTO experiments
      (
        id,
        owner_id,
        title,
        description,
        type,
        created_at,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        fluoExpId,
        adminId,
        'Live/Dead Calcein/PI Fluorescence Analysis (U87 Glioblastoma)',
        'Multi-channel microscopy evaluation of live cell viability vs dead cell compromised membrane integrity following treatment.',
        'fluorescence',
        now,
        now,
      ]
    );

    const fluoData = {

      images: [
        {
          imageId: 'img_01',

          filename:
            'U87_Control_Field_01.tif',

          imageUrl:
            'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=800&q=80',

          channels: [
            {
              channel: 'dapi',
              name:
                'DAPI (Nuclei)',
              color: '#3b82f6',
              intensityMean: 42.5,
              threshold: 30
            },
            {
              channel: 'calcein',
              name:
                'Calcein-AM (Live)',
              color: '#22c55e',
              intensityMean: 128.4,
              threshold: 40
            },
            {
              channel: 'pi',
              name:
                'Propidium Iodide (Dead)',
              color: '#ef4444',
              intensityMean: 18.2,
              threshold: 35
            }
          ],

          counts: {
            totalCells: 412,
            liveCells: 378,
            deadCells: 34,
            viabilityPercent: 91.75,
            avgLiveIntensity: 135.2,
            avgDeadIntensity: 22.4,
            liveCellDensityPerMm2: 350.0,
          },

          processedAt: now
        }
      ],

      summary: {
        totalImages: 1,
        avgViabilityPercent: 91.75,
        totalLiveCells: 378,
        totalDeadCells: 34
      }
    };

    await dbRun(
      `INSERT INTO analyses
      (
        id,
        experiment_id,
        owner_id,
        version,
        data_json,
        viability,
        status,
        ai_summary,
        created_at
      )
      VALUES (?, ?, ?, 1, ?, ?, 'completed', ?, ?)`,
      [
        'anl_fluo_sample_02',
        fluoExpId,
        adminId,
        JSON.stringify(
          fluoData
        ),
        91.75,
        `### Quantitative Fluorescence Microscopy Summary
Analysis of live/dead fluorescence microscopy images demonstrates **91.75% cell viability** in control U87 glioblastoma culture. Automated channel segmentation identified **378 live cells** (Calcein-AM positive) and **34 dead/membrane-compromised cells** (PI positive).`,
        now,
      ]
    );

    // ========================================
    // PLATE TEMPLATE
    // ========================================

    await dbRun(
      `INSERT INTO plate_templates
      (
        id,
        owner_id,
        name,
        description,
        format,
        layout_json,
        created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        'tpl_standard_96',
        adminId,
        'Standard 96-Well Control/Treatment Template',
        'Col 1: Blank, Col 2: Control, Cols 3-12: 10 Concentration Series in Triplicate/Quadruplicate',
        96,
        JSON.stringify([]),
        now
      ]
    );
  }
}

// ==========================================
// START
// ==========================================

startServer();