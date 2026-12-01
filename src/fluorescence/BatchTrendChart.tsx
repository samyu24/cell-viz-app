import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { FluorescenceImageData } from '../types/index.js';

interface BatchTrendChartProps {
  images: FluorescenceImageData[];
}

export const BatchTrendChart: React.FC<BatchTrendChartProps> = ({ images }) => {
  const formattedData = images.map((img, idx) => ({
    name: `FOV ${idx + 1}`,
    filename: img.filename || `Image_${idx + 1}`,
    viability: Number(img.counts.viabilityPercent.toFixed(1)),
    liveCells: img.counts.liveCells,
    deadCells: img.counts.deadCells,
  }));

  const avgViab = images.length > 0
    ? Number((images.reduce((sum, img) => sum + img.counts.viabilityPercent, 0) / images.length).toFixed(1))
    : 80;

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" id="chart-fluo-batch-trend">
      <div className="mb-4">
        <h3 className="text-base font-bold text-[#1a3321] flex items-center justify-between">
          <span>Live Cell Viability Trend across Microscopy FOVs</span>
          <span className="text-xs font-mono px-2.5 py-1 bg-[#eef5f1] text-[#2d5a3c] rounded-lg border border-[#d1e0d6]">
            Avg Viability: {avgViab}%
          </span>
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Viability percentage across multiple field-of-view (FOV) images in the active experiment batch.
        </p>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={formattedData}
            margin={{ top: 20, right: 30, left: 10, bottom: 25 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="name"
              tick={{ fill: '#475569', fontSize: 12 }}
              label={{
                value: 'Field of View (FOV)',
                position: 'insideBottom',
                offset: -15,
                fill: '#1e293b',
                fontSize: 12,
              }}
            />
            <YAxis
              domain={[0, 110]}
              tick={{ fill: '#475569', fontSize: 12 }}
              label={{
                value: 'Viability (%)',
                angle: -90,
                position: 'insideLeft',
                fill: '#1e293b',
                fontSize: 12,
              }}
            />
            <Tooltip
              formatter={(value: any, name: string) => {
                if (name === 'Viability') return [`${value}%`, 'Cell Viability'];
                return [value, name];
              }}
              labelFormatter={(label, payload) => {
                const fname = payload && payload[0]?.payload?.filename;
                return `${label} (${fname || ''})`;
              }}
              contentStyle={{
                backgroundColor: '#ffffff',
                borderColor: '#cbd5e1',
                borderRadius: '0.75rem',
                fontSize: '12px',
              }}
            />
            <ReferenceLine
              y={avgViab}
              stroke="#059669"
              strokeDasharray="4 4"
              label={{
                value: `Mean (${avgViab}%)`,
                position: 'right',
                fill: '#059669',
                fontSize: 11,
              }}
            />
            <Line
              type="monotone"
              dataKey="viability"
              name="Viability"
              stroke="#10b981"
              strokeWidth={3}
              dot={{ r: 6, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
              activeDot={{ r: 8 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
