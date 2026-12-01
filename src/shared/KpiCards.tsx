import React from 'react';
import { FlaskConical, Activity, AlertTriangle, CheckCircle2, TrendingUp, Microscope, Sparkles, AlertCircle } from 'lucide-react';

interface KpiCardsProps {
  type: 'mtt' | 'fluorescence';
  stats: {
    totalExperiments: number;
    avgViabilityPercent: number;
    flaggedResultsCount: number;
    avgZFactor: number;
    totalLiveCells?: number;
    totalDeadCells?: number;
  };
}

export const KpiCards: React.FC<KpiCardsProps> = ({ type, stats }) => {
  const isMtt = type === 'mtt';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {/* Total Experiments */}
      <div className="bg-white p-4 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8da494] mb-1">
            {isMtt ? 'Total MTT Experiments' : 'Total Microscopy Experiments'}
          </div>
          <div className="text-2xl font-bold font-mono text-[#1a3321]">
            {stats.totalExperiments}
          </div>
          <div className="text-[10px] text-[#2d5a3c] font-semibold flex items-center gap-1 mt-1 font-mono">
            <TrendingUp className="w-3 h-3 text-[#2d5a3c]" /> {isMtt ? 'MTT Assays' : 'Fluorescence'}
          </div>
        </div>
        <div className="w-10 h-10 rounded-lg bg-[#eef5f1] text-[#2d5a3c] flex items-center justify-center border border-[#d1e0d6]">
          {isMtt ? <FlaskConical className="w-5 h-5" /> : <Microscope className="w-5 h-5" />}
        </div>
      </div>

      {/* Mean Viability % */}
      <div className="bg-white p-4 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8da494] mb-1">
            Avg Cell Viability
          </div>
          <div className="text-2xl font-bold font-mono text-[#1a3321]">
            {stats.avgViabilityPercent}%
          </div>
          <div className="text-[10px] text-[#8da494] font-medium mt-1 font-mono">
            Relative to control baseline
          </div>
        </div>
        <div className="w-10 h-10 rounded-lg bg-[#eef5f1] text-[#2d5a3c] flex items-center justify-center border border-[#d1e0d6]">
          <Activity className="w-5 h-5" />
        </div>
      </div>

      {/* Flagged Replicates (MTT) or Total Live Cells (Microscopy) */}
      {isMtt ? (
        <div className="bg-white p-4 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#8da494] mb-1">
              Flagged Replicates
            </div>
            <div className="text-2xl font-bold font-mono text-amber-700">
              {stats.flaggedResultsCount}
            </div>
            <div className="text-[10px] text-amber-800 font-semibold mt-1 font-mono">
              Outliers &gt; 2.5 SD detected
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      ) : (
        <div className="bg-white p-4 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#8da494] mb-1">
              Total Live Cells
            </div>
            <div className="text-2xl font-bold font-mono text-[#2d5a3c]">
              {stats.totalLiveCells || 0}
            </div>
            <div className="text-[10px] text-[#2d5a3c] font-semibold flex items-center gap-1 mt-1 font-mono">
              <Sparkles className="w-3 h-3 text-[#2d5a3c]" /> Calcein-AM Positive
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-[#2d5a3c] flex items-center justify-center border border-emerald-200">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>
      )}

      {/* Z'-Factor (MTT) or Total Dead Cells (Microscopy) */}
      {isMtt ? (
        <div className="bg-white p-4 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#8da494] mb-1">
              Avg Z'-Factor
            </div>
            <div className="text-2xl font-bold font-mono text-[#2d5a3c]">
              {stats.avgZFactor}
            </div>
            <div className="text-[10px] text-[#2d5a3c] font-semibold flex items-center gap-1 mt-1 font-mono">
              <CheckCircle2 className="w-3 h-3" /> Excellent (&gt;0.5)
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#eef5f1] text-[#2d5a3c] flex items-center justify-center border border-[#d1e0d6]">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      ) : (
        <div className="bg-white p-4 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#8da494] mb-1">
              Total Dead Cells
            </div>
            <div className="text-2xl font-bold font-mono text-red-700">
              {stats.totalDeadCells || 0}
            </div>
            <div className="text-[10px] text-red-800 font-semibold flex items-center gap-1 mt-1 font-mono">
              <AlertCircle className="w-3 h-3 text-red-700" /> Propidium Iodide Positive
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-red-50 text-red-700 flex items-center justify-center border border-red-200">
            <AlertCircle className="w-5 h-5" />
          </div>
        </div>
      )}
    </div>
  );
};
