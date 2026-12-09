import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { GroupStats } from '../types/index.js';

interface MeanSdLineChartProps {
  groupStats: GroupStats[];
  unit?: string;
}

export const MeanSdLineChart: React.FC<MeanSdLineChartProps> = ({ groupStats, unit }) => {
  const resolvedUnit = unit || groupStats[0]?.unit || 'µM';
  const sorted = [...groupStats].sort((a, b) => a.concentration - b.concentration);

  const formattedData = sorted.map((item) => {
    const minSd = item.meanViability - item.sd;
    const maxSd = item.meanViability + item.sd;
    return {
      ...item,
      label: item.concentration === 0 ? 'Control' : `${item.concentration} ${resolvedUnit}`,
      sdRange: [Number(minSd.toFixed(2)), Number(maxSd.toFixed(2))],
      mean: Number(item.meanViability.toFixed(2)),
    };
  });

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" id="chart-mtt-mean-sd">
      <div className="mb-4">
        <h3 className="text-base font-bold text-[#1a3321]">Mean ± SD Viability Progression Band</h3>
        <p className="text-xs text-slate-500 mt-1">
          Blank-corrected mean cell viability trendline (blue) surrounded by shaded ±1 Standard Deviation band.
        </p>
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={formattedData} margin={{ top: 20, right: 30, left: 10, bottom: 25 }}>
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
              domain={[0, 130]}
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
                if (Array.isArray(value)) {
                  return [`${value[0]}% – ${value[1]}%`, '±1 SD Band'];
                }
                if (typeof value === 'number') {
                  return [`${value.toFixed(2)}%`, 'Mean Viability'];
                }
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
            <Legend verticalAlign="top" height={36} />
            <Area
              type="monotone"
              dataKey="sdRange"
              stroke="none"
              fill="#bfdbfe"
              fillOpacity={0.65}
              name="±1 SD Band"
            />
            <Line
              type="monotone"
              dataKey="mean"
              stroke="#2563eb"
              strokeWidth={3}
              dot={{ r: 5, fill: '#2563eb', stroke: '#ffffff', strokeWidth: 2 }}
              activeDot={{ r: 7 }}
              name="Mean Viability (%)"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
