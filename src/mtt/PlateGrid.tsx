import React, { useState } from 'react';
import { WellData } from '../types/index.js';
import { getHeatmapColor, HeatmapTheme } from '../shared/HeatmapColors.ts';
import { AlertTriangle, CheckSquare, Square } from 'lucide-react';

interface PlateGridProps {
  wells: WellData[];
  plateFormat: 96 | 384;
  theme: HeatmapTheme;
  selectedWells: number[]; // indices of selected wells
  onSelectWell: (index: number, multiSelect: boolean) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  readOnly?: boolean;
}

export const PlateGrid: React.FC<PlateGridProps> = ({
  wells,
  plateFormat,
  theme,
  selectedWells,
  onSelectWell,
  onSelectAll,
  onClearSelection,
  readOnly = false,
}) => {
  const rows = plateFormat === 96 ? 8 : 16;
  const cols = plateFormat === 96 ? 12 : 24;
  const rowLabels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'];

  const [hoveredWell, setHoveredWell] = useState<WellData | null>(null);

  // Helper to map 2D (r, c) to array index
  const getWellIndex = (r: number, c: number) => r * cols + c;

  return (
    <div className="bg-white p-4 rounded-xl border border-[#d1e0d6] shadow-sm space-y-4">
      {/* Plate Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0f4f1] pb-3">
        <div className="flex items-center gap-2">
          <span className="font-bold text-sm text-[#1a3321]">
            Microplate Layout Grid ({plateFormat}-Well Format)
          </span>
          <span className="text-[10px] font-mono font-bold text-[#2d5a3c] bg-[#eef5f1] px-2 py-0.5 rounded border border-[#d1e0d6]">
            {wells.length} WELLS CONFIGURED
          </span>
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2 text-xs font-semibold">
            <button
              id="plate-select-all-btn"
              onClick={onSelectAll}
              className="px-2.5 py-1 bg-[#f9fbf9] hover:bg-[#eef5f1] text-[#1a3321] border border-[#d1e0d6] rounded-md font-mono text-xs flex items-center gap-1 transition"
            >
              <CheckSquare className="w-3.5 h-3.5 text-[#2d5a3c]" /> Select All
            </button>
            <button
              id="plate-clear-selection-btn"
              onClick={onClearSelection}
              className="px-2.5 py-1 bg-[#f9fbf9] hover:bg-[#eef5f1] text-[#1a3321] border border-[#d1e0d6] rounded-md font-mono text-xs flex items-center gap-1 transition"
            >
              <Square className="w-3.5 h-3.5 text-[#8da494]" /> Clear ({selectedWells.length})
            </button>
          </div>
        )}
      </div>

      {/* Plate Grid Matrix */}
      <div className="overflow-x-auto pb-2">
        <div className="inline-block min-w-full">
          {/* Column Header Numbers */}
          <div className="flex items-center mb-1 pl-8">
            {Array.from({ length: cols }).map((_, c) => (
              <div
                key={c}
                className="w-10 sm:w-11 text-center font-mono text-[11px] font-bold text-slate-500 shrink-0"
              >
                {c + 1}
              </div>
            ))}
          </div>

          {/* Rows */}
          {Array.from({ length: rows }).map((_, r) => (
            <div key={r} className="flex items-center mb-1">
              {/* Row Header Letter */}
              <div className="w-8 font-mono text-[11px] font-bold text-slate-500 text-center shrink-0">
                {rowLabels[r]}
              </div>

              {/* Row Wells */}
              <div className="flex gap-1">
                {Array.from({ length: cols }).map((_, c) => {
                  const idx = getWellIndex(r, c);
                  const well = wells[idx] || {
                    row: r,
                    col: c,
                    rowLabel: rowLabels[r],
                    colLabel: (c + 1).toString(),
                    wellName: `${rowLabels[r]}${c + 1}`,
                    type: 'empty',
                    rawAbsorbance: 0,
                  };

                  const isSelected = selectedWells.includes(idx);
                  const viability = well.viabilityPercent ?? 100;
                  const color = well.type === 'blank'
                    ? '#94a3b8'
                    : well.type === 'empty'
                    ? '#f1f5f9'
                    : getHeatmapColor(viability, theme);

                  return (
                    <button
                      key={c}
                      id={`well-cell-${well.wellName}`}
                      type="button"
                      onClick={(e) => onSelectWell(idx, e.shiftKey || e.metaKey || e.ctrlKey)}
                      onMouseEnter={() => setHoveredWell(well)}
                      onMouseLeave={() => setHoveredWell(null)}
                      style={{
                        backgroundColor: color,
                      }}
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-lg border flex flex-col items-center justify-center relative transition transform hover:scale-105 ${
                        isSelected
                          ? 'ring-2 ring-slate-900 ring-offset-2 z-10 font-bold border-slate-900 shadow-md'
                          : 'border-slate-300/60 hover:border-slate-600'
                      }`}
                    >
                      {/* Well Name */}
                      <span
                        className={`text-[9px] font-mono font-semibold ${
                          well.type === 'blank' || well.type === 'empty'
                            ? 'text-slate-700'
                            : 'text-slate-900 drop-shadow-sm'
                        }`}
                      >
                        {well.wellName}
                      </span>

                      {/* Absorbance / Viability value preview */}
                      <span className="text-[9px] font-mono font-bold leading-none mt-0.5 text-slate-900">
                        {well.type === 'blank'
                          ? 'BLK'
                          : well.rawAbsorbance
                          ? well.rawAbsorbance.toFixed(2)
                          : '0.00'}
                      </span>

                      {/* Flag Warning Badge */}
                      {well.isFlagged && (
                        <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-amber-500 text-white flex items-center justify-center">
                          <AlertTriangle className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Well Legend & Hover Tooltip Card */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-3 border-t border-slate-100 text-xs">
        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-slate-600 font-medium">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-500 border border-emerald-600 inline-block" />
            <span>High Viability (100%)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-yellow-500 border border-yellow-600 inline-block" />
            <span>Medium (50%)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-red-500 border border-red-600 inline-block" />
            <span>Cytotoxic (0%)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-slate-400 border border-slate-500 inline-block" />
            <span>Blank</span>
          </div>
        </div>

        {/* Hover Inspector */}
        {hoveredWell && (
          <div className="bg-[#0d1f13] text-white px-3 py-1.5 rounded-lg font-mono text-[11px] shadow-md border border-[#1a3321] flex items-center gap-3">
            <span className="font-bold text-[#4ade80]">Well {hoveredWell.wellName}</span>
            <span>OD: {hoveredWell.rawAbsorbance.toFixed(3)}</span>
            {hoveredWell.viabilityPercent !== undefined && (
              <span>Viability: {hoveredWell.viabilityPercent.toFixed(1)}%</span>
            )}
            {hoveredWell.concentration !== undefined && (
              <span>Conc: {hoveredWell.concentration} µM</span>
            )}
            {hoveredWell.isFlagged && (
              <span className="text-amber-400 font-bold">⚠️ Flagged Outlier</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
