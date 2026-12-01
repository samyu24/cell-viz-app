import React from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from 'recharts';
import { CellCountResult } from '../types/index.js';

interface ViabilityPieChartProps {
  counts: CellCountResult;
}

export const ViabilityPieChart: React.FC<ViabilityPieChartProps> = ({ counts }) => {
  const total = counts.liveCells + counts.deadCells || 1;
  const livePct = Number(((counts.liveCells / total) * 100).toFixed(1));
  const deadPct = Number(((counts.deadCells / total) * 100).toFixed(1));

  const data = [
    { name: 'Live Cells (Calcein+)', value: counts.liveCells, pct: livePct, color: '#22c55e' },
    { name: 'Dead Cells (PI+)', value: counts.deadCells, pct: deadPct, color: '#ef4444' },
  ];

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" id="chart-fluo-viability-pie">
      <div className="mb-4">
        <h3 className="text-base font-bold text-[#1a3321]">
          Live vs. Dead Cell Viability Composition
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Proportion of Calcein-AM live cells (green) versus Propidium Iodide dead cells (red) in the active field of view.
        </p>
      </div>

      <div className="h-72 w-full relative">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip
              formatter={(value: any, name: string) => [
                `${value} cells (${name.includes('Live') ? livePct : deadPct}%)`,
                name,
              ]}
              contentStyle={{
                backgroundColor: '#ffffff',
                borderColor: '#cbd5e1',
                borderRadius: '0.75rem',
                fontSize: '12px',
              }}
            />
            <Legend verticalAlign="bottom" height={36} />
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={65}
              outerRadius={95}
              paddingAngle={4}
              label={({ payload }: any) => `${payload?.pct || 0}%`}
            >
              {data.map((entry, index) => (
                <Cell key={`pie-cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>

        {/* Center label showing total cell count */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-8">
          <span className="text-2xl font-bold text-slate-900 font-mono">{counts.totalCells}</span>
          <span className="text-[10px] uppercase font-semibold text-slate-500 tracking-wider">Total Cells</span>
        </div>
      </div>
    </div>
  );
};
