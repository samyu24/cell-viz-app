import React, { useState } from 'react';
import { Layers, Upload, Play, CheckCircle } from 'lucide-react';

interface BatchProcessorProps {
  onBatchProcessed: (batchImages: any[]) => void;
}

export const BatchProcessor: React.FC<BatchProcessorProps> = ({ onBatchProcessed }) => {
  const [imageFiles, setImageFiles] = useState<string[]>([
    'U87_Control_Field_01.tif',
    'U87_Treatment_5uM_Field_02.tif',
    'U87_Treatment_25uM_Field_03.tif',
  ]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const handleRunBatch = () => {
    setIsProcessing(true);
    setTimeout(() => {
      const mockBatch = imageFiles.map((fn, idx) => ({
        imageId: `img_${idx}_${Date.now()}`,
        filename: fn,
        imageUrl:
          idx === 0
            ? 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=800&q=80'
            : 'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=800&q=80',
        channels: [
          { channel: 'dapi', name: 'DAPI (Nuclei)', color: '#3b82f6', intensityMean: 40 + idx * 5, threshold: 30 },
          { channel: 'calcein', name: 'Calcein-AM (Live)', color: '#22c55e', intensityMean: 130 - idx * 25, threshold: 40 },
          { channel: 'pi', name: 'Propidium Iodide (Dead)', color: '#ef4444', intensityMean: 15 + idx * 20, threshold: 35 },
        ],
        counts: {
          totalCells: 400 + idx * 20,
          liveCells: Math.max(50, 360 - idx * 80),
          deadCells: 40 + idx * 100,
          viabilityPercent: Number((((360 - idx * 80) / (400 + idx * 20)) * 100).toFixed(2)),
          avgLiveIntensity: 130 - idx * 20,
          avgDeadIntensity: 20 + idx * 15,
          liveCellDensityPerMm2: Number(((360 - idx * 80) / 1.08).toFixed(1)),
        },
        processedAt: new Date().toISOString(),
      }));

      setIsProcessing(false);
      onBatchProcessed(mockBatch);
    }, 800);
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-blue-700" />
          <h3 className="text-base font-bold text-slate-900">
            Batch Multi-Image Microscopy Queue
          </h3>
        </div>
        <span className="text-xs text-slate-500 font-mono">
          {imageFiles.length} Images Queued
        </span>
      </div>

      <div className="space-y-2">
        {imageFiles.map((f, i) => (
          <div
            key={i}
            className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800"
          >
            <span>{f}</span>
            <span className="text-[10px] text-emerald-700 font-bold uppercase bg-emerald-50 px-2 py-0.5 rounded">
              Ready
            </span>
          </div>
        ))}
      </div>

      <button
        id="run-batch-processing-btn"
        type="button"
        disabled={isProcessing}
        onClick={handleRunBatch}
        className="w-full py-2.5 bg-[#0d1f13] hover:bg-emerald-950 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition"
      >
        <Play className="w-4 h-4 fill-white" />
        {isProcessing ? 'Processing Image Pipeline...' : 'Execute Automated Batch Segmentation'}
      </button>
    </div>
  );
};
