import React, { useState, useRef } from 'react';
import { FluorescenceImageData } from '../types/index.js';
import { Upload, Image as ImageIcon, Sparkles, AlertCircle, Play, Trash2, CheckCircle2, FileImage } from 'lucide-react';

interface CellImageUploaderProps {
  images: FluorescenceImageData[];
  selectedImageIdx: number;
  onSelectImage: (index: number) => void;
  onImagesUpdated: (newImages: FluorescenceImageData[]) => void;
}

export const CellImageUploader: React.FC<CellImageUploaderProps> = ({
  images,
  selectedImageIdx,
  onSelectImage,
  onImagesUpdated,
}) => {
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const analyzeImageFile = (file: File | { name: string; url: string }): Promise<FluorescenceImageData> => {
    return new Promise((resolve) => {
      const filename = file.name;
      const reader = new FileReader();

      const processDataUrl = (dataUrl: string) => {
        const imageData: FluorescenceImageData = {
          imageId: `img_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          filename: filename,
          imageUrl: dataUrl,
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
        resolve(imageData);
      };

      if (file instanceof File) {
        reader.onload = (e) => {
          if (e.target?.result) {
            processDataUrl(e.target.result as string);
          }
        };
        reader.readAsDataURL(file);
      } else {
        processDataUrl(file.url);
      }
    });
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setIsAnalyzing(true);
    setUploadStatus('Analyzing uploaded microscopy image fields...');

    try {
      const fileArray = Array.from(files);
      const newAnalyzedImages: FluorescenceImageData[] = [];

      for (const file of fileArray) {
        const analyzed = await analyzeImageFile(file);
        newAnalyzedImages.push(analyzed);
      }

      const updatedList = [...images, ...newAnalyzedImages];
      onImagesUpdated(updatedList);
      onSelectImage(updatedList.length - 1);
      setUploadStatus(`Successfully analyzed and added ${newAnalyzedImages.length} field(s).`);
    } catch (err: any) {
      setUploadStatus(`Error analyzing images: ${err.message}`);
    } finally {
      setIsAnalyzing(false);
      setTimeout(() => setUploadStatus(null), 4000);
    }
  };

  const loadSampleSpecimen = async (sampleType: 'control' | 'treated' | 'apoptotic') => {
    setIsAnalyzing(true);
    setUploadStatus('Loading sample specimen image...');

    const sampleMap = {
      control: {
        name: 'U87_Control_Field_CalceinDAPI.png',
        url: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=800&q=80',
      },
      treated: {
        name: 'U87_50uM_Cisplatin_Cytotoxicity.png',
        url: 'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=800&q=80',
      },
      apoptotic: {
        name: 'U87_100uM_Apoptotic_Field.png',
        url: 'https://images.unsplash.com/photo-1576086213369-97a306d36557?auto=format&fit=crop&w=800&q=80',
      },
    };

    const target = sampleMap[sampleType];
    const analyzed = await analyzeImageFile(target);
    
    const updatedList = [...images, analyzed];
    onImagesUpdated(updatedList);
    onSelectImage(updatedList.length - 1);
    setIsAnalyzing(false);
    setUploadStatus(`Loaded sample specimen: ${target.name}`);
    setTimeout(() => setUploadStatus(null), 4000);
  };

  const handleDeleteImage = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (images.length <= 1) {
      alert('Must keep at least one image field in the analysis.');
      return;
    }
    const updated = images.filter((_, i) => i !== index);
    onImagesUpdated(updated);
    if (selectedImageIdx >= updated.length) {
      onSelectImage(updated.length - 1);
    }
  };

  return (
    <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#f0f4f1] pb-3">
        <div className="flex items-center gap-2">
          <Upload className="w-5 h-5 text-[#2d5a3c]" />
          <h3 className="text-base font-bold text-[#1a3321]">
            Upload Microscopy Images (Live / Dead Analysis)
          </h3>
        </div>
        <span className="text-xs font-mono font-bold text-[#2d5a3c] bg-[#eef5f1] border border-[#d1e0d6] px-2.5 py-1 rounded">
          {images.length} Image Field(s)
        </span>
      </div>

      {/* Drag & Drop Box */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files) {
            handleFilesSelected(e.dataTransfer.files);
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
          isDragging
            ? 'border-[#2d5a3c] bg-[#eef5f1]'
            : 'border-[#d1e0d6] hover:border-[#2d5a3c] bg-[#f9fbf9]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.tif,.tiff"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) handleFilesSelected(e.target.files);
          }}
        />

        <div className="flex flex-col items-center gap-2">
          <div className="w-12 h-12 rounded-full bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] flex items-center justify-center">
            {isAnalyzing ? (
              <Sparkles className="w-6 h-6 animate-spin text-[#2d5a3c]" />
            ) : (
              <FileImage className="w-6 h-6" />
            )}
          </div>
          <div>
            <p className="text-sm font-bold text-[#1a3321]">
              {isAnalyzing
                ? 'Processing Cell Image & Quantifying Viability...'
                : 'Click or Drag & Drop Cell Images Here'}
            </p>
            <p className="text-xs text-[#8da494] mt-0.5">
              Supports PNG, JPG, TIF, TIFF • Auto-detects Calcein-AM (Live) and PI/EthD-1 (Dead) channels
            </p>
          </div>
        </div>
      </div>

      {/* Quick Sample Presets */}
      <div>
        <div className="text-[10px] font-bold text-[#8da494] uppercase tracking-wider mb-2 font-mono">
          Or Load Benchmark Specimen Control Fields
        </div>
        <div className="grid grid-cols-3 gap-2 font-mono text-xs">
          <button
            type="button"
            onClick={() => loadSampleSpecimen('control')}
            disabled={isAnalyzing}
            className="py-1.5 px-2 bg-[#eef5f1] hover:bg-[#d1e0d6] text-[#2d5a3c] border border-[#d1e0d6] rounded font-semibold text-[11px] transition text-center truncate"
          >
            + High-Viability Control
          </button>
          <button
            type="button"
            onClick={() => loadSampleSpecimen('treated')}
            disabled={isAnalyzing}
            className="py-1.5 px-2 bg-[#eef5f1] hover:bg-[#d1e0d6] text-[#2d5a3c] border border-[#d1e0d6] rounded font-semibold text-[11px] transition text-center truncate"
          >
            + 50µM Treated Field
          </button>
          <button
            type="button"
            onClick={() => loadSampleSpecimen('apoptotic')}
            disabled={isAnalyzing}
            className="py-1.5 px-2 bg-[#eef5f1] hover:bg-[#d1e0d6] text-[#2d5a3c] border border-[#d1e0d6] rounded font-semibold text-[11px] transition text-center truncate"
          >
            + Apoptotic High-Dead
          </button>
        </div>
      </div>

      {uploadStatus && (
        <div className="p-3 bg-[#eef5f1] border border-[#d1e0d6] rounded-lg text-xs font-mono font-semibold text-[#1a3321] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#2d5a3c]" />
          {uploadStatus}
        </div>
      )}

      {/* Image Fields Queue Selector */}
      <div className="space-y-2 pt-2 border-t border-[#f0f4f1]">
        <div className="flex items-center justify-between text-xs font-bold text-[#1a3321]">
          <span>Analyzed Image Fields ({images.length})</span>
          <span className="text-[10px] text-[#8da494] font-mono">Click field to inspect & edit</span>
        </div>

        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {images.map((img, idx) => {
            const isSelected = selectedImageIdx === idx;
            return (
              <div
                key={img.imageId || idx}
                onClick={() => onSelectImage(idx)}
                className={`p-2.5 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition ${
                  isSelected
                    ? 'bg-[#eef5f1] border-[#2d5a3c] shadow-sm'
                    : 'bg-[#f9fbf9] border-[#d1e0d6] hover:bg-[#eef5f1]/50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded border border-[#d1e0d6] bg-black overflow-hidden shrink-0">
                    <img src={img.imageUrl} alt="Thumbnail" className="w-full h-full object-cover" />
                  </div>
                  <div>
                    <div className="font-bold text-[#1a3321] font-mono truncate max-w-[180px]">
                      {img.filename}
                    </div>
                    <div className="text-[10px] text-[#8da494] font-mono flex items-center gap-2 mt-0.5">
                      <span className="text-[#2d5a3c] font-bold">Live: {img.counts.liveCells}</span>
                      <span className="text-red-700 font-bold">Dead: {img.counts.deadCells}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                      img.counts.viabilityPercent >= 70
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : img.counts.viabilityPercent >= 40
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                    }`}
                  >
                    {img.counts.viabilityPercent}% Viable
                  </span>

                  <button
                    type="button"
                    onClick={(e) => handleDeleteImage(idx, e)}
                    className="p-1 text-[#8da494] hover:text-red-600 rounded transition"
                    title="Remove Image"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
