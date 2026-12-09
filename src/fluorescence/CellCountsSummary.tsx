import React from 'react';
import {
  CellCountResult,
  FluorescenceAnalysisMethod,
  YoloConfidenceStats,
} from '../types/index.js';
import {
  Activity,
  CheckCircle2,
  XCircle,
  Users,
  Scale,
  AlertTriangle,
  Cpu,
} from 'lucide-react';

interface CellCountsSummaryProps {
  counts: CellCountResult;
  analysisMethod?: FluorescenceAnalysisMethod;
  analysisMethodLabel?: string;
  confidenceStats?: YoloConfidenceStats | null;
  fallbackWarning?: string;
  detectionsCount?: number;
}

export const CellCountsSummary: React.FC<CellCountsSummaryProps> = ({
  counts,
  analysisMethod,
  analysisMethodLabel,
  confidenceStats,
  fallbackWarning,
  detectionsCount,
}) => {
  const isFallback = analysisMethod === 'channel_fallback';
  const isYolo = analysisMethod === 'yolo';

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3 gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-emerald-700" />
          <h3 className="text-base font-bold text-slate-900">
            Quantitative Cell Counts &amp; Density
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {isYolo && (
            <span
              id="fluo-method-badge"
              className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full flex items-center gap-1"
            >
              <Cpu className="w-3 h-3" /> YOLO Inference (Authoritative)
            </span>
          )}
          {isFallback && (
            <span
              id="fluo-method-badge"
              className="text-[10px] font-mono font-bold text-amber-900 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-full flex items-center gap-1"
            >
              <AlertTriangle className="w-3 h-3 text-amber-600" /> Fallback Channel Analysis
            </span>
          )}
          <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
            {counts.viabilityPercent}% Viable
          </span>
        </div>
      </div>

      {isFallback && (
        <div
          id="fluo-fallback-warning-banner"
          className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-[11px] text-amber-950 flex items-start gap-2.5 leading-relaxed"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block">
              Generated Using Fallback Multi-Channel Intensity Analysis (NOT YOLO Detections)
            </span>
            <span>
              {fallbackWarning ||
                'YOLO model inference could not execute on this checkpoint/image, so counts below were estimated via Calcein-AM/PI pixel-channel thresholding.'}
            </span>
          </div>
        </div>
      )}

      {isYolo && (
        <div
          id="fluo-yolo-success-banner"
          className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-950 flex items-center justify-between gap-2 flex-wrap font-mono"
        >
          <span>
            <strong>Authoritative Source:</strong> {analysisMethodLabel || 'YOLO Object Detection (Class 0: Live, Class 1: Dead)'}
          </span>
          {confidenceStats && (
            <span>
              Detections: {detectionsCount ?? counts.liveCells + counts.deadCells} • Avg Conf:{' '}
              {(confidenceStats.average * 100).toFixed(1)}% (min{' '}
              {(confidenceStats.minimum * 100).toFixed(1)}% / max{' '}
              {(confidenceStats.maximum * 100).toFixed(1)}%)
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono">
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="text-[10px] uppercase font-semibold text-slate-500 font-sans flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-slate-600" /> {isYolo ? 'Total Detected' : 'Total Estimated'}
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{counts.totalCells}</div>
          <div className="text-[10px] text-slate-500 font-sans mt-0.5">
            {isYolo ? 'YOLO Class 0 + Class 1' : 'Channel Estimate / DAPI'}
          </div>
        </div>

        <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl">
          <div className="text-[10px] uppercase font-semibold text-emerald-900 font-sans flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Live Cells
          </div>
          <div className="text-2xl font-bold text-emerald-800 mt-1">{counts.liveCells}</div>
          <div className="text-[10px] text-emerald-700 font-sans mt-0.5">
            {isYolo ? 'YOLO Class 0 (Live)' : 'Calcein-AM Channel Est.'}
          </div>
        </div>

        <div className="p-4 bg-red-50/60 border border-red-200 rounded-xl">
          <div className="text-[10px] uppercase font-semibold text-red-900 font-sans flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5 text-red-600" /> Dead Cells
          </div>
          <div className="text-2xl font-bold text-red-800 mt-1">{counts.deadCells}</div>
          <div className="text-[10px] text-red-700 font-sans mt-0.5">
            {isYolo ? 'YOLO Class 1 (Dead)' : 'PI Channel Estimate'}
          </div>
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
