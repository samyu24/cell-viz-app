import React, { useState, useEffect } from 'react';
import { Experiment, FluorescenceImageData, FluorescenceAnalysisData } from '../types/index.js';
import { useAuth } from '../auth/AuthContext';
import { ChannelSplitter } from './ChannelSplitter.tsx';
import { CellCountsSummary } from './CellCountsSummary.tsx';

import { CellImageUploader } from './CellImageUploader.tsx';
import { CommentsSection } from '../shared/CommentsSection.tsx';
import { ViabilityPieChart } from './ViabilityPieChart.tsx';
import { ChannelIntensityChart } from './ChannelIntensityChart.tsx';
import { ViabilityGauge } from './ViabilityGauge.tsx';
import { BatchTrendChart } from './BatchTrendChart.tsx';
import { FluorescencePdfReport } from './FluorescencePdfReport.tsx';
import { Microscope, Save, CheckCircle2, Sparkles, Layers, Loader2, BarChart3 } from 'lucide-react';

interface FluorescenceViewProps {
  experiment: Experiment;
  initialAnalysis?: any;
  onAnalysisSaved?: () => void;
  onBack?: () => void;
}

export const FluorescenceView: React.FC<FluorescenceViewProps> = ({
  experiment,
  initialAnalysis,
  onAnalysisSaved,
  onBack,
}) => {
  const { token, user } = useAuth();

  const defaultImage: FluorescenceImageData = {
    imageId: 'img_default',
    filename: 'U87_Microscopy_Field_01.tif',
    imageUrl: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=800&q=80',
    backgroundSubtracted: true,
    channels: [
      { channel: 'dapi', name: 'DAPI (Nuclei)', color: '#3b82f6', intensityMean: 0, threshold: 30 },
      { channel: 'calcein', name: 'Calcein-AM (Live)', color: '#22c55e', intensityMean: 0, threshold: 40 },
      { channel: 'pi', name: 'Propidium Iodide (Dead)', color: '#ef4444', intensityMean: 0, threshold: 35 },
    ],
    counts: {
      totalCells: 0,
      liveCells: 0,
      deadCells: 0,
      viabilityPercent: 0,
      avgLiveIntensity: 0,
      avgDeadIntensity: 0,
      liveCellDensityPerMm2: 0,
    },
    processedAt: new Date().toISOString(),
  };

  const [images, setImages] = useState<FluorescenceImageData[]>([defaultImage]);
  const [selectedImageIdx, setSelectedImageIdx] = useState<number>(0);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [hasAnalyzed, setHasAnalyzed] = useState<boolean>(
    Boolean(initialAnalysis?.data_json?.images?.length)
  );

  useEffect(() => {
    if (initialAnalysis?.data_json?.images && initialAnalysis.data_json.images.length > 0) {
      setImages(initialAnalysis.data_json.images);
      setHasAnalyzed(true);
    }
  }, [initialAnalysis]);

  const activeImage = images[selectedImageIdx] || defaultImage;

  const handleAnalyzeImage = async () => {
    if (!activeImage) return;
    setIsAnalyzing(true);
    try {
      const storedToken = localStorage.getItem('token') || token;
      const resImg = await fetch(activeImage.imageUrl);
      const blob = await resImg.blob();
      const formData = new FormData();
      formData.append('image', blob, activeImage.filename || 'fluorescence_image.png');
      if (activeImage.roi) {
        formData.append('roi', JSON.stringify(activeImage.roi));
      }
      const thresholds = {
        dapi: activeImage.channels.find(c => c.channel.toLowerCase().includes('dapi'))?.threshold || 30,
        calcein: activeImage.channels.find(c => c.channel.toLowerCase().includes('calcein'))?.threshold || 40,
        pi: activeImage.channels.find(c => c.channel.toLowerCase().includes('pi'))?.threshold || 35,
      };
      formData.append('thresholds', JSON.stringify(thresholds));

      const res = await fetch('/api/fluorescence/analyze', {
        method: 'POST',
        headers: {
          ...(storedToken ? { Authorization: `Bearer ${storedToken}` } : {}),
        },
        body: formData,
      });

      const data = await res.json();
      if (res.ok && data.success) {
        const updated = [...images];
        const cur = updated[selectedImageIdx];
        if (cur) {
          if (data.counts) cur.counts = data.counts;
          if (data.channels) cur.channels = data.channels;
          if (data.roi) cur.roi = data.roi;
        }
        setImages(updated);
        setHasAnalyzed(true);
        setTimeout(() => {
          document.getElementById('fluo-analysis-graphs-section')?.scrollIntoView({ behavior: 'smooth' });
        }, 200);
      } else {
        alert(data.error || 'Failed to analyze fluorescence image');
      }
    } catch (err: any) {
      alert('Error analyzing fluorescence image: ' + err.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSaveAnalysis = async () => {
    setIsSaving(true);
    setSaveMessage(null);
    try {
      const totalLive = images.reduce((s, i) => s + i.counts.liveCells, 0);
      const totalDead = images.reduce((s, i) => s + i.counts.deadCells, 0);
      const avgViab = images.length > 0
        ? Number((images.reduce((s, i) => s + i.counts.viabilityPercent, 0) / images.length).toFixed(2))
        : 85.0;

      const payload: FluorescenceAnalysisData = {
        images,
        summary: {
          totalImages: images.length,
          avgViabilityPercent: avgViab,
          totalLiveCells: totalLive,
          totalDeadCells: totalDead,
        },
      };

      const res = await fetch('/api/fluorescence/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          experiment_id: experiment.id,
          data: payload,
        }),
      });

      if (res.ok) {
        setSaveMessage('Fluorescence analysis saved successfully!');
        if (onAnalysisSaved) onAnalysisSaved();
      } else {
        const errData = await res.json();
        setSaveMessage(`Save failed: ${errData.error}`);
      }
    } catch (err: any) {
      setSaveMessage(`Save error: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div id="fluorescence-view-root" className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-mono uppercase tracking-wider font-bold">
              Multi-Channel Cytometry
            </span>
            <span className="text-xs text-slate-400">• {images.length} Image Field(s)</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">{experiment.title}</h1>
          {experiment.description && (
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">{experiment.description}</p>
          )}
        </div>

        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
            >
              Back to Dashboard
            </button>
          )}

          {user?.role !== 'viewer' && (
            <button
              id="save-fluorescence-analysis-btn"
              onClick={handleSaveAnalysis}
              disabled={isSaving}
              className="px-4 py-2 bg-[#0d1f13] hover:bg-emerald-950 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
            >
              <Save className="w-4 h-4 text-emerald-400" />
              {isSaving ? 'Saving...' : 'Save Cytometry Analysis'}
            </button>
          )}
        </div>
      </div>

      {saveMessage && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            saveMessage.includes('successfully')
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> {saveMessage}
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Image Channels & Alignment */}
        <div className="lg:col-span-7 space-y-6">
          <ChannelSplitter
            imageData={activeImage}
            onThresholdsChanged={(newTh) => {
              // Update thresholds in state for background noise cutoff parameters
              const updated = [...images];
              const cur = updated[selectedImageIdx];
              if (cur) {
                cur.channels = cur.channels.map(c => {
                  if (c.channel === 'dapi') return { ...c, threshold: newTh.dapi };
                  if (c.channel === 'calcein') return { ...c, threshold: newTh.calcein };
                  if (c.channel === 'pi') return { ...c, threshold: newTh.pi };
                  return c;
                });
                setImages(updated);
              }
            }}
          />



          {/* Prominent Analyse Button */}
          <div className="pt-2">
            <button
              id="fluo-analyse-btn"
              type="button"
              disabled={isAnalyzing}
              onClick={handleAnalyzeImage}
              className="w-full py-4 bg-[#0d1f13] hover:bg-[#1a3321] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-2xl text-base font-bold transition shadow-lg border border-[#2d5a3c] flex items-center justify-center gap-3 cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-6 h-6 text-[#4ade80] animate-spin" />
                  <span>ANALYSING FLUORESCENCE CHANNELS & COUNTING CELLS...</span>
                </>
              ) : (
                <>
                  <Microscope className="w-6 h-6 text-[#4ade80]" />
                  <span>ANALYSE FLUORESCENCE IMAGE & GENERATE GRAPHS</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Column: Counts Summary & Batch Queue */}
        <div className="lg:col-span-5 space-y-6">
          <CellCountsSummary counts={activeImage.counts} />

          <CellImageUploader
            images={images}
            selectedImageIdx={selectedImageIdx}
            onSelectImage={(idx) => setSelectedImageIdx(idx)}
            onImagesUpdated={(newImgs) => setImages(newImgs)}
          />

          <CommentsSection
            experimentId={experiment.id}
            comments={[]}
            onCommentAdded={() => {}}
          />
        </div>
      </div>

      {/* 5 Fluorescence Analysis Graphs & PDF Download (Visible After Analyse is Clicked) */}
      {hasAnalyzed && (
        <div id="fluo-analysis-graphs-section" className="space-y-6 pt-6 border-t border-slate-200">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#1a3321] flex items-center gap-2">
                <BarChart3 className="w-6 h-6 text-[#2d5a3c]" /> Fluorescence Cytometry Analytics & Multi-Channel Graphs
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Cell viability breakdown, Calcein/PI composition, radial viability gauge, channel intensity profile, and batch FOV trends.
              </p>
            </div>
          </div>

          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ViabilityPieChart counts={activeImage.counts} />
              <ViabilityGauge viabilityPercent={activeImage.counts.viabilityPercent} />
            </div>

            <ChannelIntensityChart channels={activeImage.channels} />

            <BatchTrendChart images={images} />

            <div className="pt-4 flex justify-center">
              <FluorescencePdfReport
                experiment={experiment}
                activeImage={activeImage}
                images={images}
                researcherName={user?.name || 'Researcher'}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
