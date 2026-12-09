import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
  ErrorBar,
} from 'recharts';
import { GroupStats } from '../types/index.js';

interface ViabilityBarChartProps {
  groupStats: GroupStats[];
  unit?: string;
}

export const ViabilityBarChart: React.FC<ViabilityBarChartProps> = ({ groupStats, unit }) => {
  const resolvedUnit = unit || groupStats[0]?.unit || 'µM';

  const getBarColor = (viability: number) => {
    if (viability >= 70) return '#10b981';
    if (viability >= 40) return '#f59e0b';
    return '#ef4444';
  };

  const sorted = [...groupStats].sort((a, b) => a.concentration - b.concentration);
  const formattedData = sorted.map((item) => ({
    ...item,
    label: item.concentration === 0 ? `Control` : `${item.concentration} ${resolvedUnit}`,
    sdValue: [0, item.sd],
  }));

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" id="chart-mtt-viability-bar">
      <div className="mb-4">
        <h3 className="text-base font-bold text-[#1a3321] flex items-center justify-between">
          <span>Cell Viability (%) by Concentration Group</span>
          <span className="text-xs font-mono font-normal text-slate-500">
            Green: ≥70% | Amber: 40–70% | Red: &lt;40%
          </span>
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Blank-corrected mean cell viability percentage relative to control (±SD error bars).
        </p>
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={formattedData} margin={{ top: 20, right: 30, left: 10, bottom: 25 }}>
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
              domain={[0, 120]}
              tick={{ fill: '#475569', fontSize: 12 }}
              label={{
                value: 'Cell Viability (%)',
                angle: -90,
                position: 'insideLeft',
                fill: '#1e293b',
                fontSize: 12,
              }}
            />
            <Tooltip
              formatter={(value: any, name: string) => {
                if (typeof value === 'number') return [`${value.toFixed(2)}%`, 'Viability'];
                return [value, name];
              }}
              labelFormatter={(label) => `Group: ${label}`}
              contentStyle={{
                backgroundColor: '#ffffff',
                borderColor: '#cbd5e1',
                borderRadius: '0.75rem',
                fontSize: '12px',
              }}
            />
            <ReferenceLine
              y={70}
              stroke="#10b981"
              strokeDasharray="4 4"
              label={{ value: '70% Threshold', position: 'right', fill: '#059669', fontSize: 11 }}
            />
            <ReferenceLine
              y={50}
              stroke="#ef4444"
              strokeDasharray="4 4"
              label={{ value: '50% IC50 Ref', position: 'right', fill: '#dc2626', fontSize: 11 }}
            />
            <Bar dataKey="meanViability" radius={[6, 6, 0, 0]} name="Viability" isAnimationActive={false}>
              {formattedData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={getBarColor(entry.meanViability)} />
              ))}
              <ErrorBar dataKey="sd" width={4} strokeWidth={2} stroke="#334155" />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
