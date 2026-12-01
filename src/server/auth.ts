import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { dbGet, dbQuery, dbRun } from './db.js';
import { Role, User, AuditLogEntry } from '../types/index.js';

import dotenv from 'dotenv';
dotenv.config();

export const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('JWT_SECRET environment variable is required. Add it to your .env file.');
const JWT_EXPIRES_IN = '24h';
const REFRESH_EXPIRES_IN = '7d';

export interface AuthRequest extends Request {
  user?: User;
}

export function generateTokens(user: { id: string; email: string; role: Role }) {
  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
  const refreshToken = jwt.sign(
    { id: user.id, type: 'refresh' },
    JWT_SECRET,
    { expiresIn: REFRESH_EXPIRES_IN }
  );
  return { token, refreshToken };
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function comparePassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export async function authenticateToken(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : undefined;

  if (!token) {
    res.status(401).json({ error: 'Authentication token required' });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET!, { algorithms: ['HS256'] }) as any;
    if (decoded.type === 'refresh' || decoded.type === 'reset') {
      res.status(403).json({ error: 'Invalid token type for API access' });
      return;
    }
    const user = await dbGet<User>('SELECT id, email, role, name, created_at FROM users WHERE id = ?', [decoded.id]);
    if (!user) {
      res.status(401).json({ error: 'User account no longer exists' });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    res.status(403).json({ error: 'Invalid or expired token' });
  }
}

export function requireRole(...roles: Role[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: `Forbidden: requires ${roles.join(' or ')} role` });
      return;
    }
    next();
  };
}

export async function checkExperimentAccess(
  experimentId: string,
  userId: string,
  userRole: Role,
  requiredPermission: 'view' | 'edit' = 'view'
): Promise<{ hasAccess: boolean; isOwner: boolean; permission?: 'view' | 'edit' }> {
  if (userRole === 'admin') {
    return { hasAccess: true, isOwner: true, permission: 'edit' };
  }

  const exp = await dbGet('SELECT owner_id FROM experiments WHERE id = ?', [experimentId]);
  if (!exp) return { hasAccess: false, isOwner: false };

  if (exp.owner_id === userId) {
    return { hasAccess: true, isOwner: true, permission: 'edit' };
  }

  const collab = await dbGet(
    'SELECT permission FROM collaborators WHERE experiment_id = ? AND user_id = ?',
    [experimentId, userId]
  );

  if (!collab) return { hasAccess: false, isOwner: false };

  if (requiredPermission === 'edit' && collab.permission !== 'edit') {
    return { hasAccess: false, isOwner: false, permission: 'view' };
  }

  return { hasAccess: true, isOwner: false, permission: collab.permission };
}

export async function logAudit(
  userId: string | undefined,
  action: AuditLogEntry['action'],
  entity: AuditLogEntry['entity'],
  entityId: string,
  details?: string
): Promise<void> {
  const id = 'audit_' + Math.random().toString(36).substring(2, 11) + Date.now();
  const timestamp = new Date().toISOString();
  await dbRun(
    'INSERT INTO audit_log (id, user_id, action, entity, entity_id, details, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, userId || 'system', action, entity, entityId, details || '', timestamp]
  );
}
