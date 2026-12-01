import React from 'react';
import {
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Scatter,
} from 'recharts';
import { IC50Result, GroupStats } from '../types/index.js';
import { Activity, Target, ShieldCheck } from 'lucide-react';

interface DoseResponseCurveProps {
  ic50Result?: IC50Result;
  groupStats?: GroupStats[];
  title?: string;
}

export const DoseResponseCurve: React.FC<DoseResponseCurveProps> = ({
  ic50Result,
  groupStats = [],
  title = 'Dose-Response Cytotoxicity Curve (4-PL Hill Fit)',
}) => {
  if (!ic50Result || groupStats.length === 0) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-400">
        No concentration data available for dose-response curve generation.
      </div>
    );
  }

  // Generate smooth 4-PL Hill model fitted curve points for plotting
  const fitCurvePoints: { conc: number; logConc: number; fittedViability: number }[] = [];
  const minConc = Math.min(...groupStats.filter(g => g.concentration > 0).map(g => g.concentration), 0.01);
  const maxConc = Math.max(...groupStats.map(g => g.concentration), 100);

  const startLog = Math.log10(minConc / 2);
  const endLog = Math.log10(maxConc * 2);

  for (let i = 0; i <= 60; i++) {
    const logVal = startLog + (i / 60) * (endLog - startLog);
    const concVal = Math.pow(10, logVal);
    // Hill equation: y = Bottom + (Top - Bottom) / (1 + (x / IC50)^HillSlope)
    const fitted =
      ic50Result.bottom +
      (ic50Result.top - ic50Result.bottom) /
        (1 + Math.pow(concVal / ic50Result.ic50, ic50Result.hillSlope));

    fitCurvePoints.push({
      conc: Number(concVal.toFixed(3)),
      logConc: Number(logVal.toFixed(2)),
      fittedViability: Number(fitted.toFixed(2)),
    });
  }

  // Format real experimental scatter points
  const scatterPoints = groupStats
    .filter(g => g.concentration > 0)
    .map(g => ({
      conc: g.concentration,
      logConc: Number(Math.log10(g.concentration).toFixed(2)),
      meanViability: g.meanViability,
      sd: g.sd,
      sem: g.sem,
      n: g.n,
      pValue: g.pValueVsControl,
      significance: g.significance,
    }));

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      {/* Header & KPI Metrics Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-700" /> {title}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            4-Parameter Logistic Hill fit with 95% Confidence Bounds
          </p>
        </div>

        {/* Stats Badges */}
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
          <div className={`${ic50Result.status === 'unreliable' ? 'bg-amber-50 border border-amber-200' : 'bg-emerald-50 border border-emerald-200'} px-3 py-1.5 rounded-xl`}>
            <span className="text-slate-500 text-[10px] block uppercase">
              {ic50Result.status === 'unreliable' ? 'Estimated IC₅₀' : 'Calculated IC₅₀'}
            </span>
            <span className={`${ic50Result.status === 'unreliable' ? 'text-amber-800' : 'text-emerald-800'} font-bold text-base`}>
              {ic50Result.ic50} µM {ic50Result.status === 'unreliable' && '(graphical estimate)'}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
            <span className="text-slate-500 text-[10px] block uppercase">95% CI Bounds</span>
            <span className="text-slate-800 font-semibold">
              {ic50Result.status === 'unreliable' ? 'N/A' : `${ic50Result.ci95Low} – ${ic50Result.ci95High} µM`}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
            <span className="text-slate-500 text-[10px] block uppercase">Hill Slope (B)</span>
            <span className="text-slate-800 font-semibold">
              {ic50Result.status === 'unreliable' ? 'N/A' : `${ic50Result.hillSlope}`}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
            <span className="text-slate-500 text-[10px] block uppercase">Fit R² Quality</span>
            <span className="text-emerald-700 font-bold">{ic50Result.r2}</span>
          </div>
        </div>
      </div>

      {/* Recharts Chart Canvas */}
      <div className="h-80 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 20, right: 30, bottom: 20, left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis
              dataKey="logConc"
              type="number"
              domain={['auto', 'auto']}
              unit=""
              tickFormatter={(val) => `${Math.pow(10, val).toFixed(2)}`}
              stroke="#64748b"
              fontSize={11}
              label={{ value: 'Log Concentration (µM)', position: 'insideBottom', offset: -10, fill: '#64748b', fontSize: 11 }}
            />
            <YAxis
              domain={[0, 120]}
              stroke="#64748b"
              fontSize={11}
              label={{ value: 'Cell Viability (%)', angle: -90, position: 'insideLeft', fill: '#64748b', fontSize: 11 }}
            />

            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload;
                  return (
                    <div className="bg-slate-900 text-white p-3 rounded-xl font-mono text-xs shadow-xl space-y-1">
                      <div className="font-bold text-emerald-400">
                        Concentration: {data.conc || Math.pow(10, data.logConc).toFixed(2)} µM
                      </div>
                      {data.fittedViability !== undefined && (
                        <div>4-PL Fit: {data.fittedViability}%</div>
                      )}
                      {data.meanViability !== undefined && (
                        <div>
                          Mean Viability: {data.meanViability}% (±{data.sem} SEM)
                        </div>
                      )}
                      {data.significance && (
                        <div className="text-amber-400 text-[11px]">
                          p-val vs Ctrl: {data.pValue} ({data.significance})
                        </div>
                      )}
                    </div>
                  );
                }
                return null;
              }}
            />

            {/* Reference Line for IC50 Inflection at 50% Viability (only when reliable) */}
            {ic50Result.status !== 'unreliable' && (
              <>
                <ReferenceLine y={50} stroke="#ef4444" strokeDasharray="4 4" label={{ value: '50% Viability', fill: '#ef4444', fontSize: 10 }} />
                <ReferenceLine x={Math.log10(ic50Result.ic50)} stroke="#10b981" strokeDasharray="4 4" label={{ value: `IC50: ${ic50Result.ic50} µM`, fill: '#059669', fontSize: 10 }} />
              </>
            )}

            {/* Continuous 4-PL Hill Fit Line (only when reliable/statistically appropriate) */}
            {ic50Result.status !== 'unreliable' && (
              <Line
                data={fitCurvePoints}
                type="monotone"
                dataKey="fittedViability"
                stroke="#059669"
                strokeWidth={2.5}
                dot={false}
                isAnimationActive={false}
              />
            )}

            {/* Experimental Data Points */}
            <Scatter
              data={scatterPoints}
              dataKey="meanViability"
              fill="#0d1f13"
              stroke="#10b981"
              strokeWidth={2}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Statistical Group Table */}
      <div className="overflow-x-auto border-t border-slate-100 pt-3 pdf-exclude">
        <table className="w-full text-left text-xs font-mono">
          <thead className="text-slate-500 uppercase tracking-wider text-[10px]">
            <tr>
              <th className="py-2">Group Conc.</th>
              <th className="py-2">Mean Viability %</th>
              <th className="py-2">SD</th>
              <th className="py-2">SEM</th>
              <th className="py-2">Replicates (N)</th>
              <th className="py-2 text-right">Significance vs Control</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-800">
            {groupStats.map((g) => (
              <tr key={g.concentration} className="hover:bg-slate-50">
                <td className="py-2 font-bold text-slate-900">{g.groupName}</td>
                <td className="py-2 text-emerald-800 font-bold">{g.meanViability}%</td>
                <td className="py-2 text-slate-500">±{g.sd}</td>
                <td className="py-2 text-slate-500">±{g.sem}</td>
                <td className="py-2">{g.n}</td>
                <td className="py-2 text-right">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      g.significance === 'ns'
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    p = {g.pValueVsControl ?? '1.00'} ({g.significance || 'ns'})
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
