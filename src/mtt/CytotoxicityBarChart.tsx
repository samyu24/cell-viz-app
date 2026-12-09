import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ErrorBar,
} from 'recharts';
import { GroupStats } from '../types/index.js';

interface CytotoxicityBarChartProps {
  groupStats: GroupStats[];
  unit?: string;
}

export const CytotoxicityBarChart: React.FC<CytotoxicityBarChartProps> = ({ groupStats, unit }) => {
  const resolvedUnit = unit || groupStats[0]?.unit || 'µM';

  const getBarColor = (cyto: number) => {
    if (cyto > 60) return '#ef4444';
    if (cyto >= 30) return '#f59e0b';
    return '#10b981';
  };

  const sorted = [...groupStats].sort((a, b) => a.concentration - b.concentration);
  const formattedData = sorted.map((item) => {
    const cyto = item.meanCytotoxicity !== undefined ? item.meanCytotoxicity : 100 - item.meanViability;
    return {
      ...item,
      label: item.concentration === 0 ? 'Control' : `${item.concentration} ${resolvedUnit}`,
      cytotoxicity: Number(cyto.toFixed(2)),
      sdValue: item.sd,
    };
  });

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" id="chart-mtt-cytotoxicity-bar">
      <div className="mb-4">
        <h3 className="text-base font-bold text-[#1a3321] flex items-center justify-between">
          <span>Cytotoxicity (%) by Concentration Group</span>
          <span className="text-xs font-mono font-normal text-slate-500">
            Red: &gt;60% | Amber: 30–60% | Green: &lt;30%
          </span>
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Mean cytotoxicity percentage (100% − Viability%) across tested concentrations (±SD error bars).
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
              domain={['auto', 110]}
              tick={{ fill: '#475569', fontSize: 12 }}
              label={{
                value: 'Cytotoxicity (%)',
                angle: -90,
                position: 'insideLeft',
                fill: '#1e293b',
                fontSize: 12,
              }}
            />
            <Tooltip
              formatter={(value: any, name: string) => {
                if (typeof value === 'number') return [`${value.toFixed(2)}%`, 'Cytotoxicity'];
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
            <Bar dataKey="cytotoxicity" radius={[6, 6, 0, 0]} name="Cytotoxicity" isAnimationActive={false}>
              {formattedData.map((entry, index) => (
                <Cell key={`cyto-cell-${index}`} fill={getBarColor(entry.cytotoxicity)} />
              ))}
              <ErrorBar dataKey="sdValue" width={4} strokeWidth={2} stroke="#334155" />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
