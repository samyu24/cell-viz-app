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
import { Activity } from 'lucide-react';

interface DoseResponseCurveProps {
  ic50Result?: IC50Result;
  groupStats?: GroupStats[];
  title?: string;
  unit?: string;
}

function formatConcValue(val: number): string {
  if (!Number.isFinite(val)) return '';
  if (val >= 100) return Number(val.toFixed(1)).toString();
  if (val >= 1) return Number(val.toFixed(2)).toString();
  if (val >= 0.01) return Number(val.toFixed(3)).toString();
  return Number(val.toPrecision(2)).toString();
}

export const DoseResponseCurve: React.FC<DoseResponseCurveProps> = ({
  ic50Result,
  groupStats = [],
  title = 'Dose-Response Cytotoxicity Curve (4-PL Hill Fit)',
  unit,
}) => {
  const resolvedUnit = unit || ic50Result?.unit || groupStats[0]?.unit || 'µM';

  // Ensure groups are sorted strictly in ascending numerical concentration order
  const sortedGroups = [...groupStats].sort((a, b) => a.concentration - b.concentration);
  const positiveGroups = sortedGroups.filter((g) => g.concentration > 0 && Number.isFinite(g.meanViability));

  if (!ic50Result || positiveGroups.length === 0) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
        No positive concentration data available for logarithmic dose-response curve generation.
      </div>
    );
  }

  const canPlotFit =
    ic50Result.calculable !== false &&
    ic50Result.status !== 'unreliable' &&
    ic50Result.ic50 !== null &&
    ic50Result.ic50 !== undefined &&
    ic50Result.ic50 > 0 &&
    ic50Result.top !== null &&
    ic50Result.bottom !== null &&
    ic50Result.hillSlope !== null;

  const minConc = Math.min(...positiveGroups.map((g) => g.concentration));
  const maxConc = Math.max(...positiveGroups.map((g) => g.concentration));

  const startLog = Math.log10(minConc) - 0.3;
  const endLog = Math.log10(maxConc) + 0.3;

  // Generate logarithmic decade ticks covering the tested concentration span
  const minDecade = Math.floor(startLog);
  const maxDecade = Math.ceil(endLog);
  const logTicks: number[] = [];
  for (let d = minDecade; d <= maxDecade; d++) {
    logTicks.push(d);
  }

  // Generate smooth 4-PL Hill model fitted curve points using the exact same log-dose equation as mttEngine.ts
  const fitCurvePoints: { conc: number; logConc: number; fittedViability: number }[] = [];
  if (canPlotFit && ic50Result.ic50 && ic50Result.top !== null && ic50Result.bottom !== null && ic50Result.hillSlope !== null) {
    const logIC50 = Math.log10(ic50Result.ic50);
    for (let i = 0; i <= 80; i++) {
      const logVal = startLog + (i / 80) * (endLog - startLog);
      const concVal = Math.pow(10, logVal);
      // 4-PL Hill equation: y = Bottom + (Top - Bottom) / (1 + 10^((LogIC50 - log10(x)) * HillSlope))
      const fitted =
        ic50Result.bottom +
        (ic50Result.top - ic50Result.bottom) /
          (1 + Math.pow(10, (logIC50 - logVal) * ic50Result.hillSlope));

      fitCurvePoints.push({
        conc: Number(concVal.toPrecision(4)),
        logConc: Number(logVal.toFixed(6)),
        fittedViability: Number(fitted.toFixed(2)),
      });
    }
  }

  // Format actual experimental scatter points (unmodified blank-corrected mean viabilities)
  const scatterPoints = positiveGroups.map((g) => ({
    conc: g.concentration,
    logConc: Number(Math.log10(g.concentration).toFixed(6)),
    meanViability: g.meanViability,
    sd: g.sd,
    sem: g.sem,
    n: g.n,
    pValue: g.pValueVsControl,
    significance: g.significance,
  }));

  const maxViab = Math.max(120, ...positiveGroups.map((g) => Math.ceil((g.meanViability + 10) / 10) * 10));
  const minViab = Math.min(0, ...positiveGroups.map((g) => Math.floor((g.meanViability - 5) / 10) * 10));

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      {/* Header & KPI Metrics Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-700" /> {title}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            4-Parameter Logistic Hill fit on logarithmic concentration axis (Control 0 {resolvedUnit} listed in table below)
          </p>
        </div>

        {/* Stats Badges */}
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
          <div
            className={`${
              !canPlotFit
                ? 'bg-red-50 border border-red-200'
                : ic50Result.status === 'questionable'
                ? 'bg-amber-50 border border-amber-200'
                : 'bg-emerald-50 border border-emerald-200'
            } px-3 py-1.5 rounded-xl`}
          >
            <span className="text-slate-500 text-[10px] block uppercase">Calculated IC₅₀</span>
            <span
              className={`${
                !canPlotFit
                  ? 'text-red-800 text-xs'
                  : ic50Result.status === 'questionable'
                  ? 'text-amber-800 text-base'
                  : 'text-emerald-800 text-base'
              } font-bold`}
            >
              {canPlotFit ? `${ic50Result.ic50} ${resolvedUnit}` : 'Not Calculable'}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
            <span className="text-slate-500 text-[10px] block uppercase">95% CI Bounds</span>
            <span className="text-slate-800 font-semibold">
              {canPlotFit && ic50Result.ci95Low !== null && ic50Result.ci95High !== null
                ? `${ic50Result.ci95Low} – ${ic50Result.ci95High} ${resolvedUnit}`
                : 'N/A'}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
            <span className="text-slate-500 text-[10px] block uppercase">Hill Slope</span>
            <span className="text-slate-800 font-semibold">
              {canPlotFit && ic50Result.hillSlope !== null ? `${ic50Result.hillSlope}` : 'N/A'}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
            <span className="text-slate-500 text-[10px] block uppercase">Fit R² Quality</span>
            <span className="text-emerald-700 font-bold">
              {canPlotFit ? ic50Result.r2.toFixed(4) : 'N/A'}
            </span>
          </div>
        </div>
      </div>

      {/* Recharts Chart Canvas */}
      <div className="h-80 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 20, right: 30, bottom: 22, left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis
              dataKey="logConc"
              type="number"
              domain={[Number(startLog.toFixed(4)), Number(endLog.toFixed(4))]}
              ticks={logTicks}
              allowDataOverflow={false}
              tickFormatter={(val) => formatConcValue(Math.pow(10, val))}
              stroke="#64748b"
              fontSize={11}
              label={{
                value: `Concentration (${resolvedUnit}, log₁₀ scale)`,
                position: 'insideBottom',
                offset: -12,
                fill: '#64748b',
                fontSize: 11,
              }}
            />
            <YAxis
              domain={[minViab, maxViab]}
              stroke="#64748b"
              fontSize={11}
              label={{
                value: 'Cell Viability (%)',
                angle: -90,
                position: 'insideLeft',
                fill: '#64748b',
                fontSize: 11,
              }}
            />

            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload;
                  const dispConc =
                    data.conc !== undefined ? data.conc : formatConcValue(Math.pow(10, data.logConc));
                  return (
                    <div className="bg-slate-900 text-white p-3 rounded-xl font-mono text-xs shadow-xl space-y-1">
                      <div className="font-bold text-emerald-400">
                        Concentration: {dispConc} {resolvedUnit}
                      </div>
                      {data.fittedViability !== undefined && (
                        <div>4-PL Fit: {data.fittedViability}%</div>
                      )}
                      {data.meanViability !== undefined && (
                        <div>
                          Mean Viability: {data.meanViability}% (±{data.sem} SEM, n={data.n})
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

            <ReferenceLine
              y={50}
              stroke="#ef4444"
              strokeDasharray="4 4"
              label={{ value: '50% Viability', fill: '#ef4444', fontSize: 10 }}
            />

            {canPlotFit && ic50Result.ic50 && (
              <ReferenceLine
                x={Number(Math.log10(ic50Result.ic50).toFixed(6))}
                stroke="#10b981"
                strokeDasharray="4 4"
                label={{
                  value: `IC50: ${ic50Result.ic50} ${resolvedUnit}`,
                  fill: '#059669',
                  fontSize: 10,
                }}
              />
            )}

            {canPlotFit && (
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

            {/* Actual Unmodified Experimental Mean Viability Points */}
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
              <th className="py-2">
                Group Conc. <span className="normal-case">({resolvedUnit})</span>
              </th>
              <th className="py-2">Mean Viability %</th>
              <th className="py-2">SD</th>
              <th className="py-2">SEM</th>
              <th className="py-2">Replicates (N)</th>
              <th className="py-2 text-right">Significance vs Control</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-800">
            {sortedGroups.map((g) => (
              <tr key={g.concentration} className="hover:bg-slate-50">
                <td className="py-2 font-bold text-slate-900">
                  {g.concentration === 0
                    ? `Control (0 ${resolvedUnit})`
                    : `${g.concentration} ${resolvedUnit}`}
                </td>
                <td className="py-2 text-emerald-800 font-bold">{g.meanViability.toFixed(2)}%</td>
                <td className="py-2 text-slate-500">±{g.sd.toFixed(2)}</td>
                <td className="py-2 text-slate-500">±{g.sem.toFixed(2)}</td>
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
