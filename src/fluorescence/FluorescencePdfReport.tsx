import React, { useState } from 'react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Download, Loader2 } from 'lucide-react';
import { Experiment, FluorescenceImageData } from '../types/index.js';

interface FluorescencePdfReportProps {
  experiment: Experiment;
  activeImage: FluorescenceImageData;
  images: FluorescenceImageData[];
  researcherName?: string;
}

export const FluorescencePdfReport: React.FC<FluorescencePdfReportProps> = ({
  experiment,
  activeImage,
  images,
  researcherName = 'Researcher',
}) => {
  const [isGenerating, setIsGenerating] = useState(false);

  const handleDownloadPdf = async () => {
    setIsGenerating(true);
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageW = doc.internal.pageSize.getWidth(); // 210 mm
      const pageH = doc.internal.pageSize.getHeight(); // 297 mm

      doc.setFillColor(13, 31, 19);
      doc.rect(0, 0, pageW, 24, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.text('CellViz Pro — Fluorescence Cell Viability Analysis Report', 14, 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Generated: ${new Date().toLocaleDateString()} | Researcher: ${researcherName}`, 14, 19);

      doc.setTextColor(26, 51, 33);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(`Experiment: ${experiment.title || 'Fluorescence Cytometry Assay'}`, 14, 34);

      const isFallback = activeImage.analysisMethod === 'channel_fallback';
      const isYolo = activeImage.analysisMethod === 'yolo';
      const methodLabel = isYolo
        ? 'YOLO Object Detection (Class 0: Live, Class 1: Dead)'
        : isFallback
        ? 'Fallback Multi-Channel Intensity Analysis (Non-YOLO)'
        : 'Legacy / Unrecorded';

      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `Cell Line: ${experiment.cell_line || 'HeLa'}   |   FOV: ${activeImage.filename || 'FOV_01'}   |   Total FOVs: ${images.length}`,
        14,
        40
      );
      doc.setFont('helvetica', 'bold');
      doc.text(`Analysis Method: ${methodLabel}`, 14, 45);

      doc.setDrawColor(209, 224, 214);
      doc.setFillColor(249, 251, 249);
      doc.rect(14, 49, pageW - 28, 45, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Cell Cytometry & Fluorescence Channel Summary', 18, 56);

      const { totalCells, liveCells, deadCells, viabilityPercent, liveCellDensityPerMm2 } = activeImage.counts;
      const cytoPercent = Math.max(0, Number((100 - viabilityPercent).toFixed(2)));

      const dapiCh = activeImage.channels.find((c) => c.channel.toLowerCase().includes('dapi'));
      const calceinCh = activeImage.channels.find((c) => c.channel.toLowerCase().includes('calcein'));
      const piCh = activeImage.channels.find((c) => c.channel.toLowerCase().includes('pi'));

      const dapiInt = dapiCh?.intensityMean ?? 0;
      const calceinInt = calceinCh?.intensityMean ?? 0;
      const piInt = piCh?.intensityMean ?? 0;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);

      doc.setFont('helvetica', 'bold');
      doc.text(isYolo ? 'Total Cells Detected:' : 'Total Cells Estimated:', 20, 65);
      doc.setFont('helvetica', 'normal');
      doc.text(`${totalCells} cells`, 66, 65);

      doc.setFont('helvetica', 'bold');
      doc.text('Live Cells:', 20, 72);
      doc.setFont('helvetica', 'normal');
      doc.text(`${liveCells} cells`, 66, 72);

      doc.setFont('helvetica', 'bold');
      doc.text('Dead Cells:', 20, 79);
      doc.setFont('helvetica', 'normal');
      doc.text(`${deadCells} cells`, 66, 79);

      doc.setFont('helvetica', 'bold');
      doc.text('Viability %:', 108, 65);
      doc.setFont('helvetica', 'normal');
      doc.text(`${viabilityPercent.toFixed(2)}%`, 155, 65);

      doc.setFont('helvetica', 'bold');
      doc.text('Cytotoxicity %:', 108, 72);
      doc.setFont('helvetica', 'normal');
      doc.text(`${cytoPercent.toFixed(2)}%`, 155, 72);

      doc.setFont('helvetica', 'bold');
      doc.text('Live Cell Density:', 108, 79);
      doc.setFont('helvetica', 'normal');
      doc.text(`${(liveCellDensityPerMm2 ?? 0).toFixed(1)} cells/mm²`, 155, 79);

      doc.setFont('helvetica', 'bold');
      doc.text('Mean Intensity (DAPI / Calcein / PI):', 20, 88);
      doc.setFont('helvetica', 'normal');
      doc.text(`${dapiInt.toFixed(1)} / ${calceinInt.toFixed(1)} / ${piInt.toFixed(1)} (scale 0-255)`, 88, 88);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Scientific Interpretation & Method Disclosure', 14, 102);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const confLine =
        isYolo && activeImage.confidenceStats
          ? ` YOLO confidence average was ${(activeImage.confidenceStats.average * 100).toFixed(1)}% (range ${(activeImage.confidenceStats.minimum * 100).toFixed(1)}%–${(activeImage.confidenceStats.maximum * 100).toFixed(1)}%).`
          : '';
      const fallbackNote = isFallback
        ? ' NOTE: Results were generated via Fallback Multi-Channel Intensity Analysis because the YOLO model could not be run; counts are intensity-based estimates rather than YOLO object detections.'
        : '';

      const interpText = `Fluorescence analysis of ${experiment.title || 'the cell specimen'} using ${methodLabel} quantified ${totalCells} cells in ${activeImage.filename}. Live cells: ${liveCells} (${viabilityPercent.toFixed(2)}% viability); dead cells: ${deadCells} (${cytoPercent.toFixed(2)}% cytotoxicity); live density: ${(liveCellDensityPerMm2 ?? 0).toFixed(1)} cells/mm².${confLine}${fallbackNote}`;

      const splitInterp = doc.splitTextToSize(interpText, pageW - 28);
      doc.text(splitInterp, 14, 108);

      const addFooter = () => {
        doc.setDrawColor(209, 224, 214);
        doc.line(14, pageH - 14, pageW - 14, pageH - 14);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(141, 164, 148);
        doc.text('Generated by CellViz Pro | Saveetha School of Engineering', 14, pageH - 8);
        doc.text(`Page ${doc.getNumberOfPages()}`, pageW - 28, pageH - 8);
      };

      const captureAndAdd = async (id: string, x: number, y: number, w: number, h: number) => {
        try {
          const el = document.getElementById(id);
          if (!el) return;

          const originalGetComputedStyle = window.getComputedStyle;
          window.getComputedStyle = function (element, pElt) {
            const style = originalGetComputedStyle(element, pElt);
            return new Proxy(style, {
              get(target, prop) {
                if (prop === 'getPropertyValue') {
                  return function (propertyName: string) {
                    const val = target.getPropertyValue(propertyName);
                    if (typeof val === 'string' && val.includes('oklch')) {
                      if (propertyName.includes('background')) return 'rgb(255, 255, 255)';
                      if (propertyName.includes('border')) return 'rgb(226, 232, 240)';
                      return 'rgb(71, 85, 105)';
                    }
                    return val;
                  };
                }
                const val = target[prop as any];
                if (typeof val === 'string' && val.includes('oklch')) {
                  const lowerProp = prop.toString().toLowerCase();
                  if (lowerProp.includes('background')) return 'rgb(255, 255, 255)';
                  if (lowerProp.includes('border')) return 'rgb(226, 232, 240)';
                  return 'rgb(71, 85, 105)';
                }
                if (typeof val === 'function') {
                  return (val as (...args: unknown[]) => unknown).bind(target);
                }
                return val;
              },
            });
          };

          let canvas;
          try {
            canvas = await html2canvas(el, {
              scale: 2,
              useCORS: true,
              backgroundColor: '#ffffff',
              logging: false,
            });
          } finally {
            window.getComputedStyle = originalGetComputedStyle;
          }

          const imgData = canvas.toDataURL('image/png');
          doc.addImage(imgData, 'PNG', x, y, w, h);
        } catch (captureErr) {
          console.error(`Failed to capture chart ${id}:`, captureErr);
        }
      };

      await captureAndAdd('chart-fluo-viability-pie', 14, 130, 88, 75);
      await captureAndAdd('chart-fluo-viability-gauge', 108, 130, 88, 75);
      addFooter();

      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(26, 51, 33);
      doc.text('Fluorescence Channels & Batch Field-of-View Progression', 14, 16);

      await captureAndAdd('chart-fluo-channel-intensity', 14, 24, 182, 85);
      await captureAndAdd('chart-fluo-batch-trend', 14, 118, 182, 85);
      addFooter();

      const safeTitle = (experiment.title || 'Fluorescence_Report').replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`${safeTitle}_Fluorescence_Report.pdf`);
    } catch (e) {
      console.error('Failed to generate Fluorescence PDF report:', e);
      alert('Could not generate PDF report. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <button
      onClick={handleDownloadPdf}
      disabled={isGenerating}
      className="px-6 py-3.5 bg-[#0d1f13] hover:bg-[#1a3321] text-white text-sm font-mono font-bold rounded-xl transition shadow-md border border-[#2d5a3c] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
    >
      {isGenerating ? (
        <>
          <Loader2 className="w-5 h-5 text-[#4ade80] animate-spin" />
          <span>GENERATING HIGH-RES A4 REPORT...</span>
        </>
      ) : (
        <>
          <Download className="w-5 h-5 text-[#4ade80]" />
          <span>DOWNLOAD PDF REPORT</span>
        </>
      )}
    </button>
  );
};
