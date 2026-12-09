import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { GroupStats } from '../types/index.js';

interface DualLineChartProps {
  groupStats: GroupStats[];
  ic50Value?: number | null;
  unit?: string;
}

export const DualLineChart: React.FC<DualLineChartProps> = ({ groupStats, ic50Value, unit }) => {
  const resolvedUnit = unit || groupStats[0]?.unit || 'µM';
  const sorted = [...groupStats].sort((a, b) => a.concentration - b.concentration);

  const formattedData = sorted.map((item) => {
    const cyto = item.meanCytotoxicity !== undefined ? item.meanCytotoxicity : 100 - item.meanViability;
    return {
      ...item,
      label: item.concentration === 0 ? 'Control' : `${item.concentration} ${resolvedUnit}`,
      viability: Number(item.meanViability.toFixed(2)),
      cytotoxicity: Number(cyto.toFixed(2)),
    };
  });

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" id="chart-mtt-dual-line">
      <div className="mb-4">
        <h3 className="text-base font-bold text-[#1a3321] flex items-center justify-between">
          <span>Viability vs. Cytotoxicity Dual Intersection Chart</span>
          {ic50Value !== undefined && ic50Value !== null ? (
            <span className="text-xs font-mono px-2.5 py-1 bg-[#eef5f1] text-[#2d5a3c] rounded-lg border border-[#d1e0d6]">
              IC₅₀ = {ic50Value.toFixed(2)} {resolvedUnit}
            </span>
          ) : (
            <span className="text-xs font-mono px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg border border-slate-200">
              IC₅₀ Not Calculable
            </span>
          )}
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Comparison of Cell Viability (%) in green and Cytotoxicity (%) in red across dose concentrations.
        </p>
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={formattedData} margin={{ top: 20, right: 30, left: 10, bottom: 25 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="label"
              tick={{ fill: '#475569', fontSize: 11 }}
              label={{
                value: `Concentration Group (${resolvedUnit})`,
                position: 'insideBottom',
                offset: -15,
                fill: '#1e293b',
                fontSize: 12,
              }}
            />
            <YAxis
              domain={['auto', 110]}
              tick={{ fill: '#475569', fontSize: 12 }}
              label={{
                value: 'Percentage (%)',
                angle: -90,
                position: 'insideLeft',
                fill: '#1e293b',
                fontSize: 12,
              }}
            />
            <Tooltip
              formatter={(value: any, name: string) => [`${Number(value).toFixed(2)}%`, name]}
              labelFormatter={(label) => `Group: ${label}`}
              contentStyle={{
                backgroundColor: '#ffffff',
                borderColor: '#cbd5e1',
                borderRadius: '0.75rem',
                fontSize: '12px',
              }}
            />
            <Legend verticalAlign="top" height={36} />
            <ReferenceLine
              y={50}
              stroke="#64748b"
              strokeDasharray="4 4"
              label={{ value: '50% Equivalence', position: 'right', fill: '#64748b', fontSize: 11 }}
            />
            <Line
              type="monotone"
              dataKey="viability"
              name="Viability (%)"
              stroke="#10b981"
              strokeWidth={3}
              dot={{ r: 5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
              activeDot={{ r: 7 }}
            />
            <Line
              type="monotone"
              dataKey="cytotoxicity"
              name="Cytotoxicity (%)"
              stroke="#ef4444"
              strokeWidth={3}
              dot={{ r: 5, fill: '#ef4444', stroke: '#ffffff', strokeWidth: 2 }}
              activeDot={{ r: 7 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
