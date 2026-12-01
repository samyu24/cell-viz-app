import React from 'react';
import {
  ResponsiveContainer,
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
} from 'recharts';

interface ViabilityGaugeProps {
  viabilityPercent: number;
}

export const ViabilityGauge: React.FC<ViabilityGaugeProps> = ({ viabilityPercent }) => {
  const getGaugeColor = (val: number) => {
    if (val >= 70) return '#10b981'; // green
    if (val >= 40) return '#f59e0b'; // amber
    return '#ef4444'; // red
  };

  const data = [
    {
      name: 'Viability',
      value: Math.min(100, Math.max(0, viabilityPercent)),
      fill: getGaugeColor(viabilityPercent),
    },
  ];

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" id="chart-fluo-viability-gauge">
      <div className="mb-4">
        <h3 className="text-base font-bold text-[#1a3321] flex items-center justify-between">
          <span>Cell Viability Semicircular Gauge</span>
          <span className="text-xs font-mono font-normal text-slate-500">
            Green: ≥70% | Amber: 40–70% | Red: &lt;40%
          </span>
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Radial gauge progress evaluating cell survival percentage relative to total detected population.
        </p>
      </div>

      <div className="h-64 w-full relative flex items-center justify-center">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%"
            cy="70%"
            innerRadius="75%"
            outerRadius="100%"
            barSize={20}
            data={data}
            startAngle={180}
            endAngle={0}
          >
            <PolarAngleAxis
              type="number"
              domain={[0, 100]}
              angleAxisId={0}
              tick={false}
            />
            <RadialBar
              background={{ fill: '#e2e8f0' }}
              dataKey="value"
              cornerRadius={10}
            />
          </RadialBarChart>
        </ResponsiveContainer>

        {/* Center overlay showing Viability % */}
        <div className="absolute top-[48%] flex flex-col items-center justify-center pointer-events-none">
          <span className="text-3xl font-extrabold text-slate-900 font-mono">
            {viabilityPercent.toFixed(1)}%
          </span>
          <span
            className="text-xs font-bold uppercase tracking-wider mt-0.5 px-2.5 py-0.5 rounded-full text-white"
            style={{ backgroundColor: getGaugeColor(viabilityPercent) }}
          >
            {viabilityPercent >= 70 ? 'High Viability' : viabilityPercent >= 40 ? 'Moderate' : 'Cytotoxic'}
          </span>
        </div>
      </div>
    </div>
  );
};
