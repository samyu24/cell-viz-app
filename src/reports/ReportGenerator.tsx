import React, { useState } from 'react';
import { Experiment, Analysis, FluorescenceImageData } from '../types/index.js';
import {
  FileText,
  Download,
  Layers,
  FlaskConical,
  Microscope,
  AlertTriangle,
  CheckCircle2,
  Cpu,
} from 'lucide-react';
import { ViabilityBarChart } from '../mtt/ViabilityBarChart.tsx';
import { CytotoxicityBarChart } from '../mtt/CytotoxicityBarChart.tsx';
import { DoseResponseCurve } from '../mtt/DoseResponseCurve.tsx';
import { MeanSdLineChart } from '../mtt/MeanSdLineChart.tsx';
import { ViabilityPieChart } from '../fluorescence/ViabilityPieChart.tsx';
import { ViabilityGauge } from '../fluorescence/ViabilityGauge.tsx';
import { ChannelIntensityChart } from '../fluorescence/ChannelIntensityChart.tsx';

interface ReportGeneratorProps {
  experiment: Experiment;
  analysis?: Analysis;
  onBack?: () => void;
  readOnly?: boolean;
}

export const ReportGenerator: React.FC<ReportGeneratorProps> = ({
  experiment,
  analysis,
  onBack,
  readOnly = false,
}) => {
  const [_unused] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const dataObj = analysis?.data_json
    ? typeof analysis.data_json === 'string'
      ? JSON.parse(analysis.data_json)
      : analysis.data_json
    : null;

  if (!analysis || !dataObj) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 shadow-sm text-center space-y-3">
        <FileText className="w-12 h-12 text-slate-300 mx-auto" />
        <h3 className="text-base font-bold text-slate-800">No Analysis Available</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          Please run the MTT or Fluorescence analysis on this experiment before viewing the report.
        </p>
      </div>
    );
  }

  // =========================================================================
  // FLUORESCENCE EXPERIMENT REPORT
  // =========================================================================
  if (experiment.type === 'fluorescence') {
    const images: FluorescenceImageData[] = Array.isArray(dataObj.images) ? dataObj.images : [];
    const summary = dataObj.summary || {
      totalImages: images.length,
      avgViabilityPercent: analysis.viability ?? 0,
      totalLiveCells: images.reduce((s, img) => s + (img.counts?.liveCells || 0), 0),
      totalDeadCells: images.reduce((s, img) => s + (img.counts?.deadCells || 0), 0),
    };
    const primaryImage = images[0];
    const hasFallback = images.some((i) => i.analysisMethod === 'channel_fallback') || summary.analysisMethod === 'channel_fallback';
    const hasYolo = images.some((i) => i.analysisMethod === 'yolo') || summary.analysisMethod === 'yolo';
    const methodLabel =
      hasYolo && hasFallback
        ? 'Mixed (YOLO + Fallback Channel Analysis)'
        : hasYolo
        ? 'YOLO Object Detection (models/best.pt)'
        : hasFallback
        ? 'Fallback Multi-Channel Intensity Analysis'
        : 'Not Recorded';

    return (
      <div id="report-generator-root" className="p-6 space-y-6 max-w-5xl mx-auto font-sans">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Microscope className="w-5 h-5 text-emerald-700" />
              <h2 className="text-base font-bold text-slate-900">
                {readOnly ? 'Public Shared Fluorescence Report' : 'Publication-Ready Fluorescence Report'}
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Multi-channel microscopy cytometry report with analysis method disclosure.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onBack && (
              <button
                onClick={onBack}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
              >
                Back
              </button>
            )}
            <button
              id="print-export-pdf-btn"
              onClick={handlePrint}
              className="px-3.5 py-1.5 bg-[#0d1f13] hover:bg-emerald-950 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" /> Download / Print Report
            </button>
          </div>
        </div>

        <div className="bg-white p-8 md:p-12 rounded-2xl border border-slate-200 shadow-lg space-y-8 print:shadow-none print:border-none">
          <div className="border-b-2 border-emerald-900 pb-6 flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="text-[10px] font-mono font-bold text-emerald-800 uppercase tracking-widest flex items-center gap-2 flex-wrap">
                <span>CellViz Pro • Fluorescence Cytometry Report</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-bold border tracking-normal ${
                    hasFallback
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : hasYolo
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {methodLabel}
                </span>
              </div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">{experiment.title}</h1>
              <div className="text-xs text-slate-500 font-mono space-y-1">
                <div>
                  <strong>Researcher:</strong> {experiment.owner_email || 'Lead Researcher'}
                </div>
                <div>
                  <strong>Cell Line:</strong> {experiment.cell_line || 'U87-MG'} | <strong>Stains/Treatment:</strong>{' '}
                  {experiment.compound || 'Calcein-AM / PI'}
                </div>
              </div>
            </div>

            <div className="text-left md:text-right font-mono text-[11px] text-slate-500 space-y-0.5">
              <div>
                <strong>Report ID:</strong> RPT-{experiment.id.slice(-6).toUpperCase()}
              </div>
              <div>
                <strong>Generated:</strong> {new Date(experiment.created_at).toLocaleDateString()}
              </div>
              <div>
                <strong>FOVs Analyzed:</strong> {images.length}
              </div>
            </div>
          </div>

          {hasFallback && (
            <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Fallback Channel Analysis Disclosure</span>
                <span>
                  One or more fields in this saved report were quantified using the built-in Otsu/multi-channel intensity fallback rather than YOLO bounding-box inference because the YOLO checkpoint was unavailable or could not be loaded. Fallback counts are pixel-intensity heuristics and are not labeled as YOLO detections.
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 font-mono">
            <div className="p-4 border border-emerald-200 bg-emerald-50 rounded-xl space-y-1">
              <span className="text-[10px] uppercase text-slate-500 block">Mean Viability</span>
              <span className="text-xl font-bold text-emerald-900 block">
                {Number(summary.avgViabilityPercent ?? 0).toFixed(2)}%
              </span>
            </div>
            <div className="p-4 border border-emerald-200 bg-white rounded-xl space-y-1">
              <span className="text-[10px] uppercase text-slate-500 block">Total Live Cells</span>
              <span className="text-xl font-bold text-emerald-800 block">{summary.totalLiveCells ?? 0}</span>
            </div>
            <div className="p-4 border border-red-200 bg-white rounded-xl space-y-1">
              <span className="text-[10px] uppercase text-slate-500 block">Total Dead Cells</span>
              <span className="text-xl font-bold text-red-700 block">{summary.totalDeadCells ?? 0}</span>
            </div>
            <div className="p-4 border border-slate-200 bg-slate-50 rounded-xl space-y-1">
              <span className="text-[10px] uppercase text-slate-500 block">Analysis Method</span>
              <span className="text-xs font-bold text-slate-800 block">{methodLabel}</span>
            </div>
          </div>

          {primaryImage && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ViabilityPieChart counts={primaryImage.counts} />
              <ViabilityGauge viabilityPercent={primaryImage.counts.viabilityPercent} />
              <div className="lg:col-span-2">
                <ChannelIntensityChart channels={primaryImage.channels} />
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h3 className="font-bold text-sm text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-emerald-800" /> Field-of-View Analysis Log
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="p-3">Filename</th>
                    <th className="p-3">Method</th>
                    <th className="p-3 text-right">Live</th>
                    <th className="p-3 text-right">Dead</th>
                    <th className="p-3 text-right">Total</th>
                    <th className="p-3 text-right">Viability %</th>
                    <th className="p-3 text-right">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {images.map((img, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-900">{img.filename}</td>
                      <td className="p-3">
                        {img.analysisMethod === 'yolo' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            YOLO (Class 0/1)
                          </span>
                        ) : img.analysisMethod === 'channel_fallback' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            Fallback Channel Analysis
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            Not Recorded
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right text-emerald-800 font-bold">{img.counts?.liveCells ?? 0}</td>
                      <td className="p-3 text-right text-red-700 font-bold">{img.counts?.deadCells ?? 0}</td>
                      <td className="p-3 text-right">{img.counts?.totalCells ?? 0}</td>
                      <td className="p-3 text-right font-bold">{Number(img.counts?.viabilityPercent ?? 0).toFixed(2)}%</td>
                      <td className="p-3 text-right text-slate-500">
                        {img.analysisMethod === 'yolo' && img.confidenceStats
                          ? `avg ${(img.confidenceStats.average * 100).toFixed(1)}%`
                          : 'N/A (heuristic)'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MTT EXPERIMENT REPORT
  // =========================================================================
  const resolvedUnit =
    dataObj.concentrationUnit ||
    experiment.concentration_unit ||
    dataObj.ic50Result?.unit ||
    'µM';

  const ic50 = dataObj.ic50Result?.ic50 ?? null;
  const isIc50Calculable =
    !dataObj.validationError &&
    dataObj.ic50Result?.calculable !== false &&
    dataObj.ic50Result?.status !== 'unreliable' &&
    ic50 !== null &&
    ic50 !== undefined;

  const hillSlope = dataObj.ic50Result?.hillSlope ?? null;
  const r2 = dataObj.ic50Result?.r2 ?? 0;
  const zFactor = dataObj.stats?.zFactor ?? 0;
  const pVal = dataObj.stats?.anova?.pValue ?? 1;

  const groupStats = [...(dataObj.stats?.groupStats || [])].sort(
    (a: any, b: any) => a.concentration - b.concentration
  );

  const ciText =
    isIc50Calculable &&
    dataObj.ic50Result?.ci95Low !== null &&
    dataObj.ic50Result?.ci95Low !== undefined &&
    dataObj.ic50Result?.ci95High !== null &&
    dataObj.ic50Result?.ci95High !== undefined
      ? `${dataObj.ic50Result.ci95Low.toFixed(3)} – ${dataObj.ic50Result.ci95High.toFixed(3)} ${resolvedUnit}`
      : 'N/A';

  const isZFactorPass = zFactor > 0.5;
  const isR2Pass = isIc50Calculable && r2 >= 0.7;
  let badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-300';
  let badgeLabel = 'EXCELLENT QUALITY';
  if (!isZFactorPass && !isR2Pass) {
    badgeClass = 'bg-red-100 text-red-800 border-red-300';
    badgeLabel = 'POOR QUALITY';
  } else if (!isZFactorPass || !isR2Pass) {
    badgeClass = 'bg-amber-100 text-amber-800 border-amber-300';
    badgeLabel = 'MARGINAL QUALITY';
  }

  const getR2Class = (v: number) => {
    if (!isIc50Calculable) return 'text-red-700 bg-red-50 border-red-200';
    if (v >= 0.85) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (v >= 0.7) return 'text-amber-700 bg-amber-50 border-amber-200';
    return 'text-red-700 bg-red-50 border-red-200';
  };
  const getZFactorClass = (v: number) => {
    if (v >= 0.5) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (v >= 0.0) return 'text-amber-700 bg-amber-50 border-amber-200';
    return 'text-red-700 bg-red-50 border-red-200';
  };
  const getPValClass = (v: number) => {
    if (v < 0.05) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    return 'text-red-700 bg-red-50 border-red-200';
  };

  const wells = dataObj.wells || [];
  const odValues = wells.filter((w: any) => w.type !== 'empty').map((w: any) => w.rawAbsorbance);
  const minHeatmapOD = odValues.length > 0 ? Math.min(...odValues) : 0.0;
  const maxHeatmapOD = odValues.length > 0 ? Math.max(...odValues) : 2.5;
  const blankAbsMean = dataObj.blankAbsorbanceMean ?? 0;

  let isNonMonotonicReport = Boolean(dataObj.isNonMonotonic);
  const concViabsReport = groupStats.map((g: any) => ({
    conc: g.concentration,
    viability: g.meanViability ?? 0,
  }));
  if (!isNonMonotonicReport) {
    for (let i = 0; i < concViabsReport.length; i++) {
      for (let j = i + 1; j < concViabsReport.length; j++) {
        if (concViabsReport[j].viability > concViabsReport[i].viability + 15 && concViabsReport[i].conc > 0) {
          isNonMonotonicReport = true;
          break;
        }
      }
      if (isNonMonotonicReport) break;
    }
  }

  const isGroupNonMonotonic = (cVal: number) => {
    if (cVal === 0) return false;
    const thisGroup = concViabsReport.find((cv: any) => cv.conc === cVal);
    if (!thisGroup) return false;
    return !!concViabsReport.find(
      (cv: any) => cv.conc > 0 && cv.conc < cVal && cv.viability < thisGroup.viability - 15
    );
  };

  const treatments = groupStats.filter((g: any) => g.concentration > 0);
  const minConc = treatments.length > 0 ? Math.min(...treatments.map((t: any) => t.concentration)) : 0;
  const maxConc = treatments.length > 0 ? Math.max(...treatments.map((t: any) => t.concentration)) : 0;
  const isBracketed = isIc50Calculable && ic50 !== null && ic50 >= minConc && ic50 <= maxConc;
  const allODValid = wells
    .filter((w: any) => w.type !== 'empty')
    .every((w: any) => w.rawAbsorbance >= 0 && w.rawAbsorbance <= 4.0);

  let maxCV = 0;
  const tableRows = groupStats.map((g: any) => {
    const matchingWells = wells.filter((w: any) =>
      g.concentration === 0
        ? w.type === 'control' && w.notes !== 'excluded'
        : w.type === 'treatment' && w.concentration === g.concentration && w.notes !== 'excluded'
    );
    const rawAbsVals =
      matchingWells.length > 0
        ? matchingWells.map((w: any) => w.rawAbsorbance?.toFixed(3) || '0.000').join(', ')
        : 'N/A';
    const corrList = matchingWells.map((w: any) => (w.rawAbsorbance ?? 0) - blankAbsMean);
    const corrMean =
      g.meanOD !== undefined
        ? g.meanOD
        : corrList.length > 0
        ? corrList.reduce((sum: number, v: number) => sum + v, 0) / corrList.length
        : 0;
    const corrSD =
      g.sdOD !== undefined
        ? g.sdOD
        : corrList.length > 1
        ? Math.sqrt(
            corrList.reduce((sum: number, v: number) => sum + Math.pow(v - corrMean, 2), 0) /
              (corrList.length - 1)
          )
        : 0;
    const cvVal = Math.abs(corrMean) > 0 ? (corrSD / Math.abs(corrMean)) * 100 : 0;
    maxCV = Math.max(maxCV, cvVal);

    return {
      concentration: g.concentration,
      groupName:
        g.concentration === 0 ? `Control (0 ${resolvedUnit})` : `${g.concentration} ${resolvedUnit}`,
      rawAbsVals,
      meanOD: corrMean,
      cv: cvVal,
      viability: g.meanViability ?? 0,
      cytotoxicity: g.meanCytotoxicity ?? 100 - (g.meanViability ?? 0),
    };
  });

  const qcRows = [
    {
      check: 'Monotonicity Check',
      result: isNonMonotonicReport
        ? 'Non-monotonic variation detected (original measurements preserved)'
        : 'Concentration-response decreases monotonically',
      status: isNonMonotonicReport ? 'Warn' : 'Pass',
    },
    {
      check: '4PL Fit Quality (R²)',
      result: isIc50Calculable ? `R² = ${r2.toFixed(4)}` : 'Fit could not converge reliably',
      status: !isIc50Calculable ? 'Fail' : r2 >= 0.85 ? 'Pass' : 'Warn',
    },
    {
      check: 'IC50 Bracket Status',
      result:
        isIc50Calculable && ic50 !== null
          ? isBracketed
            ? `IC50 (${ic50.toFixed(3)} ${resolvedUnit}) lies inside tested doses (${minConc}–${maxConc} ${resolvedUnit})`
            : `IC50 (${ic50.toFixed(3)} ${resolvedUnit}) lies outside tested doses`
          : dataObj.ic50Result?.message || 'IC50 cannot be calculated from available data',
      status: isBracketed ? 'Pass' : isIc50Calculable ? 'Warn' : 'Fail',
    },
    {
      check: 'Replicate variance (%CV)',
      result: `Max replicate variation = ${maxCV.toFixed(2)}%`,
      status: maxCV <= 15 ? 'Pass' : maxCV <= 30 ? 'Warn' : 'Fail',
    },
    {
      check: 'OD Range Validity',
      result: allODValid
        ? 'All raw OD values in range 0.000 to 4.000'
        : 'Invalid raw OD values detected outside range',
      status: allODValid ? 'Pass' : 'Fail',
    },
    {
      check: 'Positive Concentration Groups',
      result: `${treatments.length} drug concentration group(s) (${resolvedUnit})`,
      status: treatments.length >= 3 ? 'Pass' : 'Fail',
    },
  ];

  return (
    <div id="report-generator-root" className="p-6 space-y-6 max-w-5xl mx-auto font-sans">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">
              {readOnly ? 'Public Shared Laboratory Report' : 'Publication-Ready Executive Report'}
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Interactive digital preview matching the generated A4 research document (Unit: {resolvedUnit}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
            >
              Back
            </button>
          )}

          <button
            id="print-export-pdf-btn"
            onClick={handlePrint}
            className="px-3.5 py-1.5 bg-[#0d1f13] hover:bg-emerald-950 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-sm cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" /> Download Report
          </button>
        </div>
      </div>

      <div className="bg-white p-8 md:p-12 rounded-2xl border border-slate-200 shadow-lg space-y-8 print:shadow-none print:border-none">
        <div className="border-b-2 border-emerald-900 pb-6 flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="text-[10px] font-mono font-bold text-emerald-800 uppercase tracking-widest flex items-center gap-2">
              <span>CellViz Pro • Academic Research Report</span>
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border tracking-normal ${badgeClass}`}>
                {badgeLabel}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">{experiment.title}</h1>
            <div className="text-xs text-slate-500 font-mono space-y-1">
              <div>
                <strong>Researcher:</strong> {experiment.owner_email || 'Lead Researcher'}
              </div>
              <div>
                <strong>Cell Line:</strong> {experiment.cell_line || 'HeLa'} | <strong>Compound:</strong>{' '}
                {experiment.compound || 'Test Compound'} | <strong>Unit:</strong> {resolvedUnit}
              </div>
            </div>
          </div>

          <div className="text-left md:text-right font-mono text-[11px] text-slate-500 space-y-0.5">
            <div>
              <strong>Report ID:</strong> RPT-{experiment.id.slice(-6).toUpperCase()}
            </div>
            <div>
              <strong>Generated:</strong> {new Date(experiment.created_at).toLocaleDateString()}
            </div>
            <div>
              <strong>Format:</strong> {dataObj.plateFormat}-Well Plate
            </div>
          </div>
        </div>

        {/* Key Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`p-4 border rounded-xl space-y-1 ${getR2Class(r2)}`}>
            <span className="text-[10px] font-mono uppercase tracking-wider block opacity-70">Calculated IC₅₀</span>
            <span className="text-lg font-bold block">
              {isIc50Calculable && ic50 !== null ? `${ic50.toFixed(3)} ${resolvedUnit}` : 'Not Calculable'}
            </span>
            <span className="text-[9px] font-mono block opacity-85">95% CI: {ciText}</span>
          </div>

          <div className={`p-4 border rounded-xl space-y-1 ${getR2Class(r2)}`}>
            <span className="text-[10px] font-mono uppercase tracking-wider block opacity-70">R² Goodness of Fit</span>
            <span className="text-lg font-bold block">{isIc50Calculable ? r2.toFixed(4) : 'N/A'}</span>
            <span className="text-[9px] font-mono block opacity-85">
              {!isIc50Calculable
                ? 'Insufficient / non-convergent'
                : r2 >= 0.85
                ? 'Strong 4-PL Fit'
                : 'Moderate Curve Fit'}
            </span>
          </div>

          <div className={`p-4 border rounded-xl space-y-1 ${getZFactorClass(zFactor)}`}>
            <span className="text-[10px] font-mono uppercase tracking-wider block opacity-70">Z′-Factor Score</span>
            <span className="text-lg font-bold block">{zFactor.toFixed(3)}</span>
            <span className="text-[9px] font-mono block opacity-85">
              {zFactor > 0.5 ? '>0.5 = excellent assay quality' : 'Assay variance marginal/poor'}
            </span>
          </div>

          <div className={`p-4 border rounded-xl space-y-1 ${getPValClass(pVal)}`}>
            <span className="text-[10px] font-mono uppercase tracking-wider block opacity-70">ANOVA p-value</span>
            <span className="text-lg font-bold block">{pVal < 0.001 ? '< 0.001' : pVal.toFixed(4)}</span>
            <span className="text-[9px] font-mono block opacity-85">
              {pVal < 0.05 ? 'Statistically Significant' : 'Not Statistically Significant'}
            </span>
          </div>
        </div>

        {/* Live Recharts Grid */}
        <div className="space-y-4">
          <h3 className="font-bold text-sm text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-emerald-800" /> Live Interactive Chart Profiles
          </h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ViabilityBarChart groupStats={groupStats} unit={resolvedUnit} />
            <CytotoxicityBarChart groupStats={groupStats} unit={resolvedUnit} />
            <DoseResponseCurve ic50Result={dataObj.ic50Result} groupStats={groupStats} unit={resolvedUnit} />
            <MeanSdLineChart groupStats={groupStats} unit={resolvedUnit} />
          </div>
        </div>

        {/* Data Table */}
        <div className="space-y-3">
          <h3 className="font-bold text-sm text-slate-800 uppercase tracking-wider">
            Blank-Corrected Replicate Data Registry (Blank Mean = {blankAbsMean.toFixed(4)} OD)
          </h3>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead className="bg-slate-100 text-slate-600 font-semibold uppercase text-[10px] border-b border-slate-200">
                <tr>
                  <th className="p-3">
                    Concentration <span className="normal-case">({resolvedUnit})</span>
                  </th>
                  <th className="p-3">Raw Replicate ODs</th>
                  <th className="p-3 text-right">Corrected Mean OD</th>
                  <th className="p-3 text-right">%CV</th>
                  <th className="p-3 text-right">Viability %</th>
                  <th className="p-3 text-right">Cytotoxicity %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tableRows.map((row: any, idx: number) => {
                  const rowIsNonMonotonic = isGroupNonMonotonic(row.concentration);
                  let rowHighlight = 'bg-white hover:bg-slate-50';
                  if (rowIsNonMonotonic || row.cv > 30) {
                    rowHighlight = 'bg-red-50/50 hover:bg-red-50 text-red-900';
                  } else if (row.cv > 15) {
                    rowHighlight = 'bg-amber-50/50 hover:bg-amber-50 text-amber-900';
                  }

                  return (
                    <tr key={idx} className={`transition ${rowHighlight}`}>
                      <td className="p-3 font-semibold">{row.groupName}</td>
                      <td className="p-3 text-slate-500">{row.rawAbsVals}</td>
                      <td className="p-3 text-right">{row.meanOD.toFixed(4)}</td>
                      <td className="p-3 text-right font-semibold">{row.cv.toFixed(2)}%</td>
                      <td className="p-3 text-right font-semibold">{row.viability.toFixed(2)}%</td>
                      <td className="p-3 text-right">{row.cytotoxicity.toFixed(2)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* QC Scorecard */}
        <div className="space-y-3">
          <h3 className="font-bold text-sm text-slate-800 uppercase tracking-wider">
            Quality Control Diagnostics Scorecard
          </h3>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs font-sans border-collapse">
              <thead className="bg-slate-100 text-slate-600 font-semibold uppercase text-[10px] border-b border-slate-200">
                <tr>
                  <th className="p-3">Diagnostic Check</th>
                  <th className="p-3">Result Details / Measurements</th>
                  <th className="p-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-xs">
                {qcRows.map((row, idx) => {
                  let pillClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
                  let label = 'Pass';
                  if (row.status === 'Warn') {
                    pillClass = 'bg-amber-50 text-amber-800 border-amber-200';
                    label = 'Warn';
                  } else if (row.status === 'Fail') {
                    pillClass = 'bg-red-50 text-red-800 border-red-200';
                    label = 'Fail';
                  }

                  return (
                    <tr key={idx} className="hover:bg-slate-50/50">
                      <td className="p-3 font-semibold text-slate-800">{row.check}</td>
                      <td className="p-3 text-slate-600 font-sans">{row.result}</td>
                      <td className="p-3 text-right">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${pillClass}`}>
                          {label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Heatmap */}
        <div className="space-y-4">
          <h3 className="font-bold text-sm text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
            <FlaskConical className="w-4 h-4 text-emerald-800" /> 96-Well Microplate Heatmap Grid
          </h3>
          <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 overflow-x-auto">
            <div className="min-w-[640px] space-y-2">
              <div className="grid grid-cols-13 gap-1.5 text-center text-[10px] font-mono font-bold text-slate-400">
                <div></div>
                {Array.from({ length: 12 }).map((_, c) => (
                  <div key={c}>{c + 1}</div>
                ))}
              </div>
              {Array.from({ length: 8 }).map((_, r) => {
                const rowLetter = String.fromCharCode(65 + r);
                return (
                  <div key={r} className="grid grid-cols-13 gap-1.5 items-center">
                    <div className="text-[10px] font-mono font-bold text-slate-400 text-center">{rowLetter}</div>
                    {Array.from({ length: 12 }).map((_, c) => {
                      const well = wells.find((w: any) => w.row === r && w.col === c);
                      if (well && well.type !== 'empty') {
                        const ratio =
                          maxHeatmapOD > minHeatmapOD
                            ? (well.rawAbsorbance - minHeatmapOD) / (maxHeatmapOD - minHeatmapOD)
                            : 0.5;
                        const colorR = Math.round(239 + (34 - 239) * ratio);
                        const colorG = Math.round(68 + (197 - 68) * ratio);
                        const colorB = Math.round(68 + (94 - 68) * ratio);
                        return (
                          <div
                            key={c}
                            style={{ backgroundColor: `rgb(${colorR}, ${colorG}, ${colorB})` }}
                            className="aspect-video rounded border border-white/20 shadow-xs flex items-center justify-center text-[9px] font-mono font-bold text-white cursor-help hover:scale-105 hover:shadow-md transition"
                            title={`Well ${rowLetter}${c + 1}: OD = ${well.rawAbsorbance.toFixed(3)}, Concentration = ${well.concentration} ${resolvedUnit}`}
                          >
                            {well.rawAbsorbance.toFixed(2)}
                          </div>
                        );
                      }
                      return (
                        <div
                          key={c}
                          className="aspect-video rounded border border-slate-200 bg-white flex items-center justify-center text-[9px] font-mono text-slate-300"
                          title={`Well ${rowLetter}${c + 1}: Unused / Empty`}
                        >
                          -
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* References */}
        <div className="border-t border-slate-200 pt-8">
          <div className="max-w-2xl mx-auto space-y-3 bg-slate-50 p-5 rounded-2xl border border-slate-200">
            <h4 className="font-bold text-xs text-slate-900 uppercase tracking-widest text-center">
              Scientific Literature References
            </h4>
            <ul className="text-[10px] text-slate-500 space-y-2 list-decimal list-inside font-sans leading-relaxed">
              <li>
                <strong className="text-slate-700">Mosmann T. (1983).</strong> Rapid colorimetric assay for cellular growth and survival: application to proliferation and cytotoxicity assays. <em className="italic">J Immunol Methods</em>, 65(1-2), 55-63.
              </li>
              <li>
                <strong className="text-slate-700">Zhang JH, Chung TD, Oldenburg KR. (1999).</strong> A Simple Statistical Parameter for Use in Evaluation and Validation of High Throughput Screening Assays. <em className="italic">J Biomol Screen</em>, 4(2), 67-73.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
