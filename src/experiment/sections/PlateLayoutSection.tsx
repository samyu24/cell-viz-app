import React, { useState } from 'react';
import { Experiment } from '../../types/index.js';
import { Layers, CheckCircle2, FlaskConical, Filter, Info } from 'lucide-react';

interface PlateLayoutSectionProps {
  experiment: Experiment;
  analysis: any;
}

export const PlateLayoutSection: React.FC<PlateLayoutSectionProps> = ({
  experiment,
  analysis,
}) => {
  const [format, setFormat] = useState<96 | 384>(96);
  const rows = format === 96 ? 8 : 16;
  const cols = format === 96 ? 12 : 24;
  const rowLabels = 'ABCDEFGHIJKLMNOP'.slice(0, rows).split('');

  const numConcs = experiment.num_concentrations || 8;
  const numReps = experiment.num_replicates || 3;
  const compound = experiment.compound || 'Doxorubicin';

  const dataObj = analysis?.data_json
    ? typeof analysis.data_json === 'string'
      ? JSON.parse(analysis.data_json)
      : analysis.data_json
    : null;
  const concUnit =
    dataObj?.concentrationUnit ||
    experiment.concentration_unit ||
    (() => {
      try {
        const s = localStorage.getItem(`cellviz_exp_info_meta_${experiment.id}`);
        return s ? JSON.parse(s)?.concentrationUnit || 'µM' : 'µM';
      } catch {
        return 'µM';
      }
    })();

  // Standard concentration gradient for 8 doses
  const concList = [0.001, 0.01, 0.1, 0.5, 1.0, 5.0, 10.0, 50.0];

  const getWellType = (r: number, c: number) => {
    if (c === 0) return { type: 'blank', label: 'BLK', color: 'bg-slate-200 border-slate-300 text-slate-700' };
    if (c === 1) return { type: 'control', label: 'CTRL', color: 'bg-emerald-100 border-emerald-300 text-emerald-900 font-bold' };
    if (c - 2 < numConcs && r < numReps) {
      const concIdx = c - 2;
      const concVal = concList[concIdx % concList.length];
      return {
        type: 'treatment',
        label: `${concVal} ${concUnit}`,
        color: 'bg-blue-100 border-blue-300 text-blue-900 font-medium',
      };
    }
    return { type: 'empty', label: '—', color: 'bg-[#f9fbf9] border-[#d1e0d6] text-[#8da494]' };
  };

  return (
    <div className="space-y-6">
      {/* Header & Format Toggle */}
      <div className="bg-white p-5 rounded-2xl border border-[#d1e0d6] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#1a3321] flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#2d5a3c]" /> Plate Layout & Replicate Mapping
          </h2>
          <p className="text-xs text-[#8da494] mt-0.5">
            Microplate well assignments for {compound} treatment, negative controls, and blank optical density reference wells.
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <span className="text-[#8da494] font-bold">Plate Format:</span>
          <button
            onClick={() => setFormat(96)}
            className={`px-3 py-1.5 rounded-lg border font-bold transition ${
              format === 96
                ? 'bg-[#0d1f13] text-white border-[#0d1f13] shadow-sm'
                : 'bg-[#f9fbf9] text-[#1a3321] border-[#d1e0d6]'
            }`}
          >
            96-Well Format
          </button>
          <button
            onClick={() => setFormat(384)}
            className={`px-3 py-1.5 rounded-lg border font-bold transition ${
              format === 384
                ? 'bg-[#0d1f13] text-white border-[#0d1f13] shadow-sm'
                : 'bg-[#f9fbf9] text-[#1a3321] border-[#d1e0d6]'
            }`}
          >
            384-Well Format
          </button>
        </div>
      </div>

      {/* Legend & Concentration Map */}
      <div className="bg-white p-4 rounded-xl border border-[#d1e0d6] shadow-sm flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-slate-200 border border-slate-400" />
            <span className="text-[#1a3321]">Blank (Vehicle)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-emerald-100 border border-emerald-400" />
            <span className="text-[#1a3321]">Control (100% Untreated)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-blue-100 border border-blue-400" />
            <span className="text-[#1a3321]">Treatment Series ({compound})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-[#f9fbf9] border border-[#d1e0d6]" />
            <span className="text-[#8da494]">Empty Well</span>
          </div>
        </div>

        <div className="text-[11px] text-[#2d5a3c] font-semibold flex items-center gap-1">
          <Info className="w-3.5 h-3.5" />
          {numConcs} Concentrations × {numReps} Replicates
        </div>
      </div>

      {/* Plate Grid Visualization */}
      <div className="bg-white p-6 rounded-2xl border border-[#d1e0d6] shadow-sm overflow-x-auto">
        <div className="min-w-[750px]">
          {/* Column Headers */}
          <div className="grid grid-cols-13 gap-1 mb-2 font-mono text-center text-xs font-bold text-[#8da494]">
            <div className="py-1">Row</div>
            {Array.from({ length: cols }, (_, i) => i + 1).map((colNum) => (
              <div key={colNum} className="py-1 bg-[#f9fbf9] border border-[#d1e0d6] rounded text-[11px]">
                {colNum}
              </div>
            ))}
          </div>

          {/* Rows */}
          {rowLabels.map((rowLabel, rIdx) => (
            <div key={rowLabel} className="grid grid-cols-13 gap-1 mb-1 font-mono text-center text-xs">
              <div className="py-2.5 font-bold text-[#1a3321] bg-[#f9fbf9] border border-[#d1e0d6] rounded flex items-center justify-center">
                {rowLabel}
              </div>

              {Array.from({ length: cols }, (_, cIdx) => {
                const well = getWellType(rIdx, cIdx);
                return (
                  <div
                    key={`${rowLabel}${cIdx + 1}`}
                    className={`py-2 rounded border text-[10px] flex items-center justify-center transition hover:scale-105 ${well.color}`}
                    title={`Well ${rowLabel}${cIdx + 1}: ${well.label}`}
                  >
                    {well.label}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
