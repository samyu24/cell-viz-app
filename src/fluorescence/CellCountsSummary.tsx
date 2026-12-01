import React from 'react';
import { CellCountResult } from '../types/index.js';
import { Activity, CheckCircle2, XCircle, Users, Scale } from 'lucide-react';

interface CellCountsSummaryProps {
  counts: CellCountResult;
}

export const CellCountsSummary: React.FC<CellCountsSummaryProps> = ({ counts }) => {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-emerald-700" />
          <h3 className="text-base font-bold text-slate-900">
            Quantitative Cell Counts & Density
          </h3>
        </div>
        <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
          {counts.viabilityPercent}% Viable
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono">
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="text-[10px] uppercase font-semibold text-slate-500 font-sans flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-slate-600" /> Total Nuclei Count
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{counts.totalCells}</div>
          <div className="text-[10px] text-slate-500 font-sans mt-0.5">DAPI Stain</div>
        </div>

        <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl">
          <div className="text-[10px] uppercase font-semibold text-emerald-900 font-sans flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Live Cells Count
          </div>
          <div className="text-2xl font-bold text-emerald-800 mt-1">{counts.liveCells}</div>
          <div className="text-[10px] text-emerald-700 font-sans mt-0.5">Calcein-AM Positive</div>
        </div>

        <div className="p-4 bg-red-50/60 border border-red-200 rounded-xl">
          <div className="text-[10px] uppercase font-semibold text-red-900 font-sans flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5 text-red-600" /> Dead / Damaged
          </div>
          <div className="text-2xl font-bold text-red-800 mt-1">{counts.deadCells}</div>
          <div className="text-[10px] text-red-700 font-sans mt-0.5">PI Permeable</div>
        </div>

        <div className="p-4 bg-blue-50/60 border border-blue-200 rounded-xl">
          <div className="text-[10px] uppercase font-semibold text-blue-900 font-sans flex items-center gap-1">
            <Scale className="w-3.5 h-3.5 text-blue-600" /> Live Density
          </div>
          <div className="text-xl font-bold text-blue-900 mt-1">{counts.liveCellDensityPerMm2}</div>
          <div className="text-[10px] text-blue-700 font-sans mt-0.5">cells / mm²</div>
        </div>
      </div>
    </div>
  );
};
