import React, { useState } from 'react';
import { FluorescenceChannel, FluorescenceImageData } from '../types/index.js';
import { Layers, Eye, Sliders, Shield } from 'lucide-react';

interface ChannelSplitterProps {
  imageData: FluorescenceImageData;
  onThresholdsChanged?: (thresholds: { dapi: number; calcein: number; pi: number }) => void;
}

export const ChannelSplitter: React.FC<ChannelSplitterProps> = ({
  imageData,
  onThresholdsChanged,
}) => {
  const [activeChannel, setActiveChannel] = useState<'all' | 'dapi' | 'calcein' | 'pi'>('all');

  const [dapiTh, setDapiTh] = useState<number>(imageData.channels.find(c => c.channel === 'dapi')?.threshold || 30);
  const [calceinTh, setCalceinTh] = useState<number>(imageData.channels.find(c => c.channel === 'calcein')?.threshold || 40);
  const [piTh, setPiTh] = useState<number>(imageData.channels.find(c => c.channel === 'pi')?.threshold || 35);

  const handleSliderChange = (ch: 'dapi' | 'calcein' | 'pi', val: number) => {
    if (ch === 'dapi') setDapiTh(val);
    if (ch === 'calcein') setCalceinTh(val);
    if (ch === 'pi') setPiTh(val);

    if (onThresholdsChanged) {
      onThresholdsChanged({
        dapi: ch === 'dapi' ? val : dapiTh,
        calcein: ch === 'calcein' ? val : calceinTh,
        pi: ch === 'pi' ? val : piTh,
      });
    }
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      {/* Channel Header & View Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-blue-700" />
          <h3 className="text-base font-bold text-slate-900">
            Fluorescence Channel Segmentation
          </h3>
        </div>

        <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold text-slate-700">
          <button
            id="channel-view-all-btn"
            onClick={() => setActiveChannel('all')}
            className={`px-3 py-1 rounded-lg transition ${
              activeChannel === 'all' ? 'bg-slate-900 text-white shadow-sm' : 'hover:text-slate-900'
            }`}
          >
            Composite RGB
          </button>
          <button
            id="channel-view-dapi-btn"
            onClick={() => setActiveChannel('dapi')}
            className={`px-3 py-1 rounded-lg transition ${
              activeChannel === 'dapi' ? 'bg-blue-600 text-white shadow-sm' : 'hover:text-slate-900'
            }`}
          >
            DAPI (Blue)
          </button>
          <button
            id="channel-view-calcein-btn"
            onClick={() => setActiveChannel('calcein')}
            className={`px-3 py-1 rounded-lg transition ${
              activeChannel === 'calcein' ? 'bg-emerald-600 text-white shadow-sm' : 'hover:text-slate-900'
            }`}
          >
            Calcein (Green)
          </button>
          <button
            id="channel-view-pi-btn"
            onClick={() => setActiveChannel('pi')}
            className={`px-3 py-1 rounded-lg transition ${
              activeChannel === 'pi' ? 'bg-red-600 text-white shadow-sm' : 'hover:text-slate-900'
            }`}
          >
            PI (Red)
          </button>
        </div>
      </div>

      {/* Image Preview Canvas Display */}
      <div className="relative w-full h-80 rounded-2xl bg-slate-950 overflow-hidden border border-slate-800 flex items-center justify-center">
        <img
          src={imageData.imageUrl}
          alt="Microscopy Field"
          className="w-full h-full object-cover"
          style={{
            filter:
              activeChannel === 'dapi'
                ? 'hue-rotate(180deg) saturate(3) brightness(1.2)'
                : activeChannel === 'calcein'
                ? 'hue-rotate(90deg) saturate(3) brightness(1.2)'
                : activeChannel === 'pi'
                ? 'hue-rotate(320deg) saturate(3) brightness(1.2)'
                : 'contrast(1.1) brightness(1.05)',
          }}
        />

        {/* HUD Info Box */}
        <div className="absolute top-3 right-3 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-xl text-white font-mono text-xs border border-slate-700/60">
          Field: {imageData.filename}
        </div>
      </div>


    </div>
  );
};
