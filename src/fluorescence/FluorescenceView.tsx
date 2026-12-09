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
import {
  Microscope,
  Save,
  CheckCircle2,
  Loader2,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
} from 'lucide-react';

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
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [showModelDocs, setShowModelDocs] = useState<boolean>(false);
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
    setAnalyzeError(null);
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
        dapi: activeImage.channels.find((c) => c.channel.toLowerCase().includes('dapi'))?.threshold || 30,
        calcein: activeImage.channels.find((c) => c.channel.toLowerCase().includes('calcein'))?.threshold || 40,
        pi: activeImage.channels.find((c) => c.channel.toLowerCase().includes('pi'))?.threshold || 35,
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
          cur.analysisMethod = data.analysisMethod;
          cur.analysisMethodLabel = data.analysisMethodLabel;
          cur.fallbackWarning = data.fallbackWarning;
          cur.confidenceStats = data.confidenceStats || null;
          cur.detectionsCount = Array.isArray(data.detections) ? data.detections.length : 0;
          cur.modelInfo = data.model || undefined;
          cur.processedAt = data.processedAt || new Date().toISOString();
        }
        setImages(updated);
        setHasAnalyzed(true);
        setTimeout(() => {
          document.getElementById('fluo-analysis-graphs-section')?.scrollIntoView({ behavior: 'smooth' });
        }, 200);
      } else {
        setAnalyzeError(data.error || 'Failed to analyze fluorescence image.');
      }
    } catch (err: any) {
      setAnalyzeError('Error analyzing fluorescence image: ' + err.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSaveAnalysis = async () => {
    setIsSaving(true);
    setSaveMessage(null);
    try {
      const totalLive = images.reduce((s, i) => s + (i.counts?.liveCells || 0), 0);
      const totalDead = images.reduce((s, i) => s + (i.counts?.deadCells || 0), 0);
      const avgViab =
        images.length > 0
          ? Number(
              (images.reduce((s, i) => s + (i.counts?.viabilityPercent || 0), 0) / images.length).toFixed(2)
            )
          : 0;

      const yoloCount = images.filter((i) => i.analysisMethod === 'yolo').length;
      const fallbackCount = images.filter((i) => i.analysisMethod === 'channel_fallback').length;
      const overallMethod: FluorescenceAnalysisData['summary']['analysisMethod'] =
        yoloCount > 0 && fallbackCount > 0
          ? 'mixed'
          : yoloCount > 0
          ? 'yolo'
          : 'channel_fallback';

      const payload: FluorescenceAnalysisData = {
        images,
        summary: {
          totalImages: images.length,
          avgViabilityPercent: avgViab,
          totalLiveCells: totalLive,
          totalDeadCells: totalDead,
          analysisMethod: overallMethod,
          yoloImagesCount: yoloCount,
          fallbackImagesCount: fallbackCount,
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
        setSaveMessage(`Fluorescence analysis saved (${overallMethod === 'yolo' ? 'YOLO Inference' : overallMethod === 'mixed' ? 'Mixed YOLO/Fallback' : 'Fallback Channel Analysis'}).`);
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
              Multi-Channel Cytometry &amp; YOLO Detection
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
            saveMessage.includes('saved')
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> {saveMessage}
        </div>
      )}

      {analyzeError && (
        <div className="p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 bg-red-50 text-red-800 border border-red-200">
          <AlertTriangle className="w-4 h-4 text-red-600" /> {analyzeError}
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Image Channels & Alignment */}
        <div className="lg:col-span-7 space-y-6">
          <ChannelSplitter
            imageData={activeImage}
            onThresholdsChanged={(newTh) => {
              const updated = [...images];
              const cur = updated[selectedImageIdx];
              if (cur) {
                cur.channels = cur.channels.map((c) => {
                  if (c.channel === 'dapi') return { ...c, threshold: newTh.dapi };
                  if (c.channel === 'calcein') return { ...c, threshold: newTh.calcein };
                  if (c.channel === 'pi') return { ...c, threshold: newTh.pi };
                  return c;
                });
                setImages(updated);
              }
            }}
          />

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
                  <span>RUNNING YOLO &amp; MULTI-CHANNEL FLUORESCENCE ANALYSIS...</span>
                </>
              ) : (
                <>
                  <Microscope className="w-6 h-6 text-[#4ade80]" />
                  <span>ANALYSE FLUORESCENCE IMAGE &amp; GENERATE GRAPHS</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Column: Counts Summary & Batch Queue */}
        <div className="lg:col-span-5 space-y-6">
          <CellCountsSummary
            counts={activeImage.counts}
            analysisMethod={activeImage.analysisMethod}
            analysisMethodLabel={activeImage.analysisMethodLabel}
            confidenceStats={activeImage.confidenceStats}
            fallbackWarning={activeImage.fallbackWarning}
            detectionsCount={activeImage.detectionsCount}
          />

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

      {/* Dataset & YOLO Model Documentation Section */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setShowModelDocs(!showModelDocs)}
          className="w-full p-4 bg-slate-50 hover:bg-slate-100/80 transition flex items-center justify-between text-xs font-bold font-mono text-slate-800 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-700" />
            Dataset &amp; YOLO Model Documentation (Academic Provenance)
          </span>
          {showModelDocs ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showModelDocs && (
          <div className="p-6 text-xs text-slate-700 space-y-4 border-t border-slate-200">
            <p className="text-[11px] text-slate-500">
              Verified directly from project artifacts (<code>models/best.pt</code> checkpoint header and{' '}
              <code>scripts/yolo_detect.py</code>). Fields without verifiable source records in the repository are explicitly marked as <strong>NOT DOCUMENTED</strong>.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-[11px]">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-900">1. Dataset Provenance &amp; Annotations</div>
                <div><strong>Dataset Name &amp; Source:</strong> NOT DOCUMENTED (trained externally in Colab <code>/content/cellviz_yolo/data.yaml</code>)</div>
                <div><strong>Dataset Description:</strong> Two-class live/dead fluorescence cell microscopy object detection dataset (exact specimen/acquisition metadata NOT DOCUMENTED)</div>
                <div><strong>Class Definitions:</strong> Class <code>0</code> = <code>live</code> (viable/Calcein-AM+), Class <code>1</code> = <code>dead</code> (compromised/PI+)</div>
                <div><strong>Annotation Format:</strong> Ultralytics YOLO detection format (verified via <code>task: detect</code> &amp; <code>data.yaml</code>)</div>
                <div><strong>Train / Val / Test Split:</strong> NOT DOCUMENTED</div>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-900">2. YOLO Model &amp; Evaluation Metrics</div>
                <div><strong>Architecture &amp; Framework:</strong> YOLOv11n DetectionModel (<code>yolo11n.yaml</code>, Ultralytics <code>8.4.117</code>, trained <code>2026-08-11T14:24:00Z</code>)</div>
                <div><strong>Training Configuration:</strong> <code>epochs=50</code>, <code>batch=16</code>, <code>optimizer=auto</code>, <code>conf=0.25</code>, <code>iou=0.45</code> (<code>imgsz</code> header byte unreadable — NOT DOCUMENTED)</div>
                <div><strong>Precision / Recall / mAP50 / mAP50-95:</strong> NOT DOCUMENTED (no training <code>results.csv</code> present and binary weight archive fails zip central-directory check in runtime)</div>
                <div><strong>Runtime Execution Rule:</strong> Uses YOLO detections authoritatively when inference succeeds; switches transparently to multi-channel Otsu fallback with explicit warning if YOLO fails.</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Fluorescence Analysis Graphs & PDF Download */}
      {hasAnalyzed && (
        <div id="fluo-analysis-graphs-section" className="space-y-6 pt-6 border-t border-slate-200">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#1a3321] flex items-center gap-2">
                <BarChart3 className="w-6 h-6 text-[#2d5a3c]" /> Fluorescence Cytometry Analytics &amp; Multi-Channel Graphs
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Active Method: {activeImage.analysisMethodLabel || (activeImage.analysisMethod === 'yolo' ? 'YOLO Inference' : 'Fallback Multi-Channel Intensity Analysis')}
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
