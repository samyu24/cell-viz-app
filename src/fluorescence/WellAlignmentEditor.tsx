import React, { useState } from 'react';
import { AlignmentRoi } from '../types/index.js';
import { Target, Move, ZoomIn, Check } from 'lucide-react';

interface WellAlignmentEditorProps {
  roi?: AlignmentRoi;
  onRoiUpdated: (roi: AlignmentRoi) => void;
}

export const WellAlignmentEditor: React.FC<WellAlignmentEditorProps> = ({
  roi = { centerX: 150, centerY: 150, radius: 120 },
  onRoiUpdated,
}) => {
  const [centerX, setCenterX] = useState<number>(roi.centerX);
  const [centerY, setCenterY] = useState<number>(roi.centerY);
  const [radius, setRadius] = useState<number>(roi.radius);

  const handleUpdate = (newX: number, newY: number, newR: number) => {
    setCenterX(newX);
    setCenterY(newY);
    setRadius(newR);
    onRoiUpdated({ centerX: newX, centerY: newY, radius: newR });
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-blue-700" />
          <h3 className="text-base font-bold text-slate-900">
            Manual Well Alignment & ROI Mask Correction
          </h3>
        </div>
        <span className="text-xs text-slate-500 font-mono">
          Adjust ROI mask to exclude off-center meniscus edge artifacts
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-xs">
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
          <label className="block text-[10px] font-semibold uppercase text-slate-500">
            Center X Offset (px)
          </label>
          <input
            type="range"
            min={50}
            max={250}
            value={centerX}
            onChange={(e) => handleUpdate(parseInt(e.target.value), centerY, radius)}
            className="w-full accent-blue-600"
          />
          <div className="text-right font-bold text-slate-800">{centerX} px</div>
        </div>

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
          <label className="block text-[10px] font-semibold uppercase text-slate-500">
            Center Y Offset (px)
          </label>
          <input
            type="range"
            min={50}
            max={250}
            value={centerY}
            onChange={(e) => handleUpdate(centerX, parseInt(e.target.value), radius)}
            className="w-full accent-blue-600"
          />
          <div className="text-right font-bold text-slate-800">{centerY} px</div>
        </div>

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
          <label className="block text-[10px] font-semibold uppercase text-slate-500">
            Well Boundary Radius (px)
          </label>
          <input
            type="range"
            min={50}
            max={180}
            value={radius}
            onChange={(e) => handleUpdate(centerX, centerY, parseInt(e.target.value))}
            className="w-full accent-blue-600"
          />
          <div className="text-right font-bold text-slate-800">{radius} px</div>
        </div>
      </div>
    </div>
  );
};
