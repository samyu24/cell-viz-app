import React from 'react';
import { LayoutGrid, Layers, Check } from 'lucide-react';

interface PlateTemplateManagerProps {
  onApplyStandardLayout: () => void;
  onApplyRowSeriesLayout: () => void;
}

export const PlateTemplateManager: React.FC<PlateTemplateManagerProps> = ({
  onApplyStandardLayout,
  onApplyRowSeriesLayout,
}) => {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <LayoutGrid className="w-5 h-5 text-emerald-700" />
        <h3 className="text-base font-bold text-slate-900">Preset Plate Layout Templates</h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onApplyStandardLayout}
          className="p-3.5 rounded-xl border border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/40 text-left transition space-y-1 group"
        >
          <div className="text-xs font-bold text-slate-900 group-hover:text-emerald-900 flex items-center justify-between">
            <span>Standard 10-Point Dilution</span>
            <Check className="w-4 h-4 text-emerald-600 opacity-0 group-hover:opacity-100 transition" />
          </div>
          <p className="text-[11px] text-slate-500">
            Col 1: Blank • Col 2: Control (0 µM) • Cols 3-12: 10-Point 1:2 Series (0.01 - 100 µM) in Octuplicates
          </p>
        </button>

        <button
          type="button"
          onClick={onApplyRowSeriesLayout}
          className="p-3.5 rounded-xl border border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/40 text-left transition space-y-1 group"
        >
          <div className="text-xs font-bold text-slate-900 group-hover:text-emerald-900 flex items-center justify-between">
            <span>Row-Wise Compound Screening</span>
            <Check className="w-4 h-4 text-emerald-600 opacity-0 group-hover:opacity-100 transition" />
          </div>
          <p className="text-[11px] text-slate-500">
            Rows A-H: 8 Separate Compound Lines with Control in Col 12 and Blank in Col 1
          </p>
        </button>
      </div>
    </div>
  );
};
