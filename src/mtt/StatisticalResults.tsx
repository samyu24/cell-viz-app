import React from 'react';
import { StatisticalResult } from '../types/index.js';
import { Calculator } from 'lucide-react';

interface StatisticalResultsProps {
  stats: StatisticalResult;
  unit?: string;
}

export const StatisticalResults: React.FC<StatisticalResultsProps> = ({ stats, unit }) => {
  const resolvedUnit = unit || stats.groupStats?.[0]?.unit || 'µM';

  return (
    <div className="space-y-6">
      {/* Overview Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
        <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-[#8da494] font-bold">
            Z′-Factor Quality Control
          </div>
          <div className="text-2xl font-black text-[#1a3321]">{stats.zFactor}</div>
          <div className="text-[11px] text-[#2d5a3c] font-semibold">{stats.zFactorQuality}</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-[#8da494] font-bold">
            1-Way ANOVA Variance Test
          </div>
          <div className="text-2xl font-black text-[#1a3321]">F = {stats.anova.fStat}</div>
          <div className="text-[11px] text-[#2d5a3c] font-semibold">
            p-value = {stats.anova.pValue} ({stats.anova.significant ? 'p < 0.05 *' : 'ns'})
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-[#8da494] font-bold">
            Flagged Outlier Replicates
          </div>
          <div className="text-2xl font-black text-[#1a3321]">{stats.outliersCount} Outliers</div>
          <div className="text-[11px] text-[#8da494]">&gt; 2.5 SD Replicate Criterion</div>
        </div>
      </div>

      {/* Detailed Group Stats Table */}
      {stats.groupStats && stats.groupStats.length > 0 && (
        <div className="bg-white rounded-xl border border-[#d1e0d6] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#f0f4f1] bg-[#f9fbf9] flex items-center justify-between">
            <h3 className="text-xs font-bold font-mono uppercase tracking-wider text-[#1a3321] flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#2d5a3c]" /> Dose Group Means, SD, SEM &amp; Significance vs Control
            </h3>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6]">
              {stats.groupStats.length} DOSE GROUPS
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#f9fbf9] border-b border-[#d1e0d6] text-[#8da494] uppercase tracking-wider text-[10px] font-bold">
                <tr>
                  <th className="px-4 py-3">
                    Concentration <span className="normal-case">({resolvedUnit})</span>
                  </th>
                  <th className="px-4 py-3">Mean Viability</th>
                  <th className="px-4 py-3">Standard Deviation (SD)</th>
                  <th className="px-4 py-3">Standard Error (SEM)</th>
                  <th className="px-4 py-3">Sample Size (n)</th>
                  <th className="px-4 py-3 text-right">t-Test vs Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f4f1]">
                {stats.groupStats.map((grp, idx) => (
                  <tr key={idx} className="hover:bg-[#f4f8f5] transition">
                    <td className="px-4 py-3 font-bold text-[#1a3321]">
                      {grp.concentration === 0
                        ? `Control (0 ${resolvedUnit})`
                        : `${grp.concentration} ${resolvedUnit}`}
                    </td>
                    <td className="px-4 py-3 font-bold text-[#2d5a3c]">
                      {grp.meanViability.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-[#8da494]">±{grp.sd.toFixed(2)}</td>
                    <td className="px-4 py-3 text-[#8da494]">±{grp.sem.toFixed(2)}</td>
                    <td className="px-4 py-3 text-[#1a3321]">{grp.n}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#2d5a3c]">
                      {grp.significance || 'ns'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
