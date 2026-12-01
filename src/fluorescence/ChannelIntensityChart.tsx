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
} from 'recharts';
import { FluorescenceChannel } from '../types/index.js';

interface ChannelIntensityChartProps {
  channels: FluorescenceChannel[];
}

export const ChannelIntensityChart: React.FC<ChannelIntensityChartProps> = ({ channels }) => {
  const getChannelColor = (ch: string) => {
    const lower = ch.toLowerCase();
    if (lower.includes('dapi')) return '#3b82f6'; // blue
    if (lower.includes('calcein')) return '#22c55e'; // green
    if (lower.includes('pi') || lower.includes('prop')) return '#ef4444'; // red
    return '#10b981';
  };

  const formattedData = channels.map((c) => ({
    name: c.name || c.channel.toUpperCase(),
    intensity: Number(c.intensityMean.toFixed(1)),
    color: c.color || getChannelColor(c.channel),
  }));

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" id="chart-fluo-channel-intensity">
      <div className="mb-4">
        <h3 className="text-base font-bold text-[#1a3321]">
          Fluorescence Channel Intensity (0–255 scale)
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Mean pixel fluorescence intensity across DAPI nuclei, Calcein-AM live stain, and PI dead stain channels.
        </p>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={formattedData}
            margin={{ top: 20, right: 30, left: 10, bottom: 25 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="name"
              tick={{ fill: '#475569', fontSize: 12 }}
            />
            <YAxis
              domain={[0, 255]}
              tick={{ fill: '#475569', fontSize: 12 }}
              label={{
                value: 'Pixel Intensity (0–255)',
                angle: -90,
                position: 'insideLeft',
                fill: '#1e293b',
                fontSize: 12,
              }}
            />
            <Tooltip
              formatter={(value: any) => [`${value} / 255`, 'Mean Intensity']}
              contentStyle={{
                backgroundColor: '#ffffff',
                borderColor: '#cbd5e1',
                borderRadius: '0.75rem',
                fontSize: '12px',
              }}
            />
            <Bar dataKey="intensity" radius={[8, 8, 0, 0]} name="Mean Intensity">
              {formattedData.map((entry, idx) => (
                <Cell key={`channel-cell-${idx}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
