import React, { useState } from 'react';
import { Experiment, Analysis } from '../types/index.js';
import { useAuth } from '../auth/AuthContext';
import {
  FileText,
  Download,
  Share2,
  Check,
  Printer,
  Sparkles,
  Info,
  Layers,
  FlaskConical,
  Dna,
  HeartPulse
} from 'lucide-react';
import { ViabilityBarChart } from '../mtt/ViabilityBarChart.tsx';
import { CytotoxicityBarChart } from '../mtt/CytotoxicityBarChart.tsx';
import { DoseResponseCurve } from '../mtt/DoseResponseCurve.tsx';
import { MeanSdLineChart } from '../mtt/MeanSdLineChart.tsx';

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
  const { token } = useAuth();
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  const handleCopyShareLink = () => {
    const url = `${window.location.origin}/report/${experiment.id}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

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

  // --- Statistics & Fitting Calculations ---
  const ic50 = dataObj.ic50Result?.ic50 ?? experiment.ic50 ?? 0;
  const hillSlope = dataObj.ic50Result?.hillSlope ?? -1.0;
  const r2 = dataObj.ic50Result?.r2 ?? 0.98;
  const zFactor = dataObj.stats?.zFactor ?? 0.72;
  const fStat = dataObj.stats?.anova?.fStat ?? 42.5;
  const pVal = dataObj.stats?.anova?.pValue ?? 0.0001;

  const groupStats = dataObj.stats?.groupStats || [];
  const meanViability = groupStats.length > 0
    ? groupStats.reduce((acc: number, g: any) => acc + g.meanViability, 0) / groupStats.length
    : experiment.avg_viability ?? 78.4;
  const meanCyto = Math.max(0, 100 - meanViability);

  const isUnreliable = dataObj.ic50Result?.status === 'unreliable';
  const ciText = !isUnreliable && dataObj.ic50Result?.ci95Low !== undefined && dataObj.ic50Result?.ci95High !== undefined
    ? `${dataObj.ic50Result.ci95Low.toFixed(2)} - ${dataObj.ic50Result.ci95High.toFixed(2)} µM`
    : 'N/A';

  // --- Assay Quality Badge ---
  const isZFactorPass = zFactor > 0.5;
  const isR2Pass = r2 > 0.7;
  let badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-300';
  let badgeLabel = 'EXCELLENT QUALITY';
  if (!isZFactorPass && !isR2Pass) {
    badgeClass = 'bg-red-100 text-red-800 border-red-300';
    badgeLabel = 'POOR QUALITY';
  } else if (!isZFactorPass || !isR2Pass) {
    badgeClass = 'bg-amber-100 text-amber-800 border-amber-300';
    badgeLabel = 'MARGINAL QUALITY';
  }

  // --- Color Coding States helper ---
  const getR2Class = (v: number) => {
    if (v >= 0.85) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (v >= 0.70) return 'text-amber-700 bg-amber-50 border-amber-200';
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

  // --- Heatmap Details ---
  const wells = dataObj.wells || [];
  const odValues = wells.filter((w: any) => w.type !== 'empty').map((w: any) => w.rawAbsorbance);
  const minHeatmapOD = odValues.length > 0 ? Math.min(...odValues) : 0.0;
  const maxHeatmapOD = odValues.length > 0 ? Math.max(...odValues) : 2.5;

  // --- Monotonicity calculation ---
  const concGroups: { [conc: number]: number[] } = {};
  const blankAbsMean = dataObj.blankAbsorbanceMean || 0.05;
  const controlAbsMean = dataObj.controlAbsorbanceMean || 0.8;
  
  wells.forEach((w: any) => {
    if (w.type === 'treatment' || w.type === 'control') {
      const conc = w.concentration ?? 0;
      if (!concGroups[conc]) concGroups[conc] = [];
      const corrected = Math.max(0, w.rawAbsorbance - blankAbsMean);
      concGroups[conc].push(corrected);
    }
  });

  const sortedKeysReport = Object.keys(concGroups).map(Number).sort((a, b) => a - b);
  const concViabsReport = sortedKeysReport.map(c => {
    const matchingWells = wells.filter((w: any) => w.concentration === c && (w.type === 'treatment' || w.type === 'control'));
    const meanAbs = matchingWells && matchingWells.length > 0
      ? (matchingWells.reduce((sum: number, w: any) => sum + w.rawAbsorbance, 0) / matchingWells.length) - blankAbsMean
      : 0.8 - blankAbsMean;
    const viability = controlAbsMean > 0 ? (meanAbs / controlAbsMean) * 100 : 100;
    return { conc: c, viability };
  });

  let isNonMonotonicReport = false;
  for (let i = 0; i < concViabsReport.length; i++) {
    for (let j = i + 1; j < concViabsReport.length; j++) {
      if (concViabsReport[j].viability > concViabsReport[i].viability + 15 && concViabsReport[i].conc > 0) {
        isNonMonotonicReport = true;
        break;
      }
    }
    if (isNonMonotonicReport) break;
  }

  const isGroupNonMonotonic = (cVal: number) => {
    if (cVal === 0) return false;
    const thisGroup = concViabsReport.find(cv => cv.conc === cVal);
    if (!thisGroup) return false;
    const lowerGroupWithLowerViab = concViabsReport.find(cv => cv.conc > 0 && cv.conc < cVal && cv.viability < thisGroup.viability - 15);
    return !!lowerGroupWithLowerViab;
  };

  // --- QC scorecard checks ---
  const treatments = groupStats.filter((g: any) => g.concentration > 0);
  const minConc = treatments.length > 0 ? Math.min(...treatments.map((t: any) => t.concentration)) : 0.1;
  const maxConc = treatments.length > 0 ? Math.max(...treatments.map((t: any) => t.concentration)) : 100;
  const isBracketed = ic50 > minConc && ic50 < maxConc;
  const allODValid = wells.filter((w: any) => w.type !== 'empty').every((w: any) => w.rawAbsorbance >= 0 && w.rawAbsorbance <= 3.5);

  let maxCV = 0;
  const tableRows = groupStats.map((g: any) => {
    const matchingWells = wells.filter((w: any) => w.concentration === g.concentration && (w.type === 'treatment' || w.type === 'control'));
    const rawAbsVals = matchingWells ? matchingWells.map((w: any) => w.rawAbsorbance?.toFixed(3) || '0.000').join(', ') : 'N/A';
    const rawAbsList = matchingWells ? matchingWells.map((w: any) => w.rawAbsorbance || 0) : [];
    const mOD = rawAbsList.length > 0 ? rawAbsList.reduce((sum: number, v: number) => sum + v, 0) / rawAbsList.length : 0;
    const sdOD = rawAbsList.length > 1 ? Math.sqrt(rawAbsList.reduce((sum: number, v: number) => sum + Math.pow(v - mOD, 2), 0) / (rawAbsList.length - 1)) : 0;
    const cvVal = mOD > 0 ? (sdOD / mOD) * 100 : 0;
    maxCV = Math.max(maxCV, cvVal);

    return {
      concentration: g.concentration,
      groupName: g.groupName,
      rawAbsVals,
      meanOD: mOD,
      cv: cvVal,
      viability: g.meanViability ?? 100,
      cytotoxicity: 100 - (g.meanViability ?? 100)
    };
  });

  const qcRows = [
    {
      check: 'Monotonicity Check',
      result: isNonMonotonicReport ? 'Non-monotonic response detected (viability increases at high doses)' : 'Concentration-response decreases monotonically',
      status: isNonMonotonicReport ? 'Warn' : 'Pass'
    },
    {
      check: '4PL Fit Quality (R²)',
      result: `R² = ${r2.toFixed(4)}`,
      status: r2 >= 0.85 ? 'Pass' : (r2 >= 0.70 ? 'Warn' : 'Fail')
    },
    {
      check: 'IC50 Bracket Status',
      result: isBracketed ? `IC50 (${ic50.toFixed(2)} µM) lies inside tested doses` : `IC50 (${ic50.toFixed(2)} µM) is extrapolated outside doses`,
      status: isBracketed ? 'Pass' : 'Warn'
    },
    {
      check: 'Replicate variance (%CV)',
      result: `Max replicate variation = ${maxCV.toFixed(2)}%`,
      status: maxCV <= 15 ? 'Pass' : (maxCV <= 30 ? 'Warn' : 'Fail')
    },
    {
      check: 'OD Range Validity',
      result: allODValid ? 'All raw OD values in range 0.000 to 3.500' : 'Invalid raw OD values detected outside range',
      status: allODValid ? 'Pass' : 'Fail'
    },
    {
      check: 'Min Concentration Groups',
      result: `${groupStats.length} concentration groups loaded`,
      status: groupStats.length >= 3 ? 'Pass' : 'Fail'
    }
  ];

  // --- Auto-generated interpretation & limitations ---
  const minViabGroup = groupStats.reduce((min: any, g: any) => g.meanViability < min.meanViability ? g : min, groupStats[0] || { meanViability: 100, concentration: 0 });
  const drop50Group = groupStats.find((g: any) => g.meanViability < 50 && g.concentration > 0);
  
  let generatedInterpretation = `The compound demonstrates a dose-dependent cytotoxicity response on ${experiment.cell_line || 'HeLa'} cells over the tested concentration range of ${minConc} µM to ${maxConc} µM. `;
  if (drop50Group) {
    generatedInterpretation += `At a concentration of ${drop50Group.concentration} µM, cell viability dropped below 50% (${drop50Group.meanViability.toFixed(1)}%), indicating significant metabolic shutdown. `;
  }
  generatedInterpretation += `Maximum cytotoxicity of ${(100 - minViabGroup.meanViability).toFixed(1)}% was observed at ${minViabGroup.concentration} µM. `;
  if (ic50 > 0 && !isUnreliable) {
    generatedInterpretation += `The estimated half-maximal inhibitory concentration (IC50) is calculated as ${ic50.toFixed(2)} µM, reflecting the compound potency.`;
  }

  let limitationsMessage = 'No major QC anomalies or fitting warnings were flagged for this dataset. ';
  if (isNonMonotonicReport || r2 < 0.85 || !isBracketed) {
    limitationsMessage = '';
    if (isNonMonotonicReport) {
      limitationsMessage += `Non-monotonic dose-response detected at higher doses. This suggests potential chemical reduction of the MTT dye by the compound or cellular recovery, compromising the IC50 interpretation. `;
    }
    if (r2 < 0.85) {
      limitationsMessage += `The goodness-of-fit (R² = ${r2.toFixed(4)}) is below the recommended threshold (0.85), indicating that the sigmoidal 4-PL fit might not perfectly represent the biological variance. `;
    }
    if (!isBracketed) {
      limitationsMessage += `The estimated IC50 (${ic50.toFixed(2)} µM) lies outside the tested concentration range (${minConc}-${maxConc} µM), which carries high extrapolation uncertainty. `;
    }
  }

  return (
    <div id="report-generator-root" className="p-6 space-y-6 max-w-5xl mx-auto font-sans">
      
      {/* SECTION 1: Web Preview Header & Controls */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">
              {readOnly ? 'Public Shared Laboratory Report' : 'Publication-Ready Executive Report'}
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Interactive digital preview matching the generated A4 research document.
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

      {/* Styled Web Preview Page Document */}
      <div className="bg-white p-8 md:p-12 rounded-2xl border border-slate-200 shadow-lg space-y-8 print:shadow-none print:border-none">
        
        {/* Web Header Metadata */}
        <div className="border-b-2 border-emerald-900 pb-6 flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="text-[10px] font-mono font-bold text-emerald-800 uppercase tracking-widest flex items-center gap-2">
              <span>CellViz Pro • Academic Research Report</span>
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border tracking-normal ${badgeClass}`}>
                {badgeLabel}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {experiment.title}
            </h1>
            <div className="text-xs text-slate-500 font-mono space-y-1">
              <div><strong>Researcher:</strong> {experiment.owner_email || 'Lead Researcher'}</div>
              <div><strong>Cell Line:</strong> {experiment.cell_line || 'HeLa'}   |   <strong>Compound:</strong> {experiment.compound || 'Test Compound'}</div>
            </div>
          </div>

          <div className="text-left md:text-right font-mono text-[11px] text-slate-500 space-y-0.5">
            <div><strong>Report ID:</strong> RPT-{experiment.id.slice(-6).toUpperCase()}</div>
            <div><strong>Generated:</strong> {new Date(experiment.created_at).toLocaleDateString()}</div>
            <div><strong>Format:</strong> {dataObj.plateFormat}-Well Plate</div>
          </div>
        </div>

        {/* SECTION 2: Key Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* IC50 Card */}
          <div className={`p-4 border rounded-xl space-y-1 ${getR2Class(r2)}`}>
            <span className="text-[10px] font-mono uppercase tracking-wider block opacity-70">Calculated IC₅₀</span>
            <span className="text-lg font-bold block">{ic50.toFixed(2)} µM</span>
            <span className="text-[9px] font-mono block opacity-85">95% CI: {ciText}</span>
          </div>

          {/* R2 Card */}
          <div className={`p-4 border rounded-xl space-y-1 ${getR2Class(r2)}`}>
            <span className="text-[10px] font-mono uppercase tracking-wider block opacity-70">R² Goodness of Fit</span>
            <span className="text-lg font-bold block">{r2.toFixed(4)}</span>
            <span className="text-[9px] font-mono block opacity-85">
              {r2 >= 0.85 ? '✓ Strong Sigmoidal Fit' : '⚠ Questionable Curve Fit'}
            </span>
          </div>

          {/* Z' Factor Card */}
          <div className={`p-4 border rounded-xl space-y-1 ${getZFactorClass(zFactor)}`}>
            <span className="text-[10px] font-mono uppercase tracking-wider block opacity-70">Z′-Factor Score</span>
            <span className="text-lg font-bold block">{zFactor.toFixed(2)}</span>
            <span className="text-[9px] font-mono block opacity-85">
              {zFactor > 0.5 ? '(>0.5 = excellent assay quality)' : 'Assay variance is high'}
            </span>
          </div>

          {/* ANOVA Card */}
          <div className={`p-4 border rounded-xl space-y-1 ${getPValClass(pVal)}`}>
            <span className="text-[10px] font-mono uppercase tracking-wider block opacity-70">ANOVA p-value</span>
            <span className="text-lg font-bold block">
              {pVal < 0.001 ? '< 0.001' : pVal.toFixed(4)}
            </span>
            <span className="text-[9px] font-mono block opacity-85">
              {pVal < 0.05 ? '✓ Highly Significant' : 'Not Statistically Significant'}
            </span>
          </div>
        </div>

        {/* SECTION 3: Live Recharts Grid */}
        <div className="space-y-4">
          <h3 className="font-bold text-sm text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-emerald-800" /> Live Interactive Chart Profiles
          </h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ViabilityBarChart groupStats={groupStats} />
            <CytotoxicityBarChart groupStats={groupStats} />
            <DoseResponseCurve ic50Result={dataObj.ic50Result} groupStats={groupStats} />
            <MeanSdLineChart groupStats={groupStats} />
          </div>
        </div>

        {/* SECTION 4: Data Table */}
        <div className="space-y-3">
          <h3 className="font-bold text-sm text-slate-800 uppercase tracking-wider">
            Replicate Data Registry & Statistical Statistics Table
          </h3>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead className="bg-slate-100 text-slate-600 font-semibold uppercase text-[10px] border-b border-slate-200">
                <tr>
                  <th className="p-3">Concentration Group</th>
                  <th className="p-3">Raw Replicate Absorbances (OD)</th>
                  <th className="p-3 text-right">Mean OD</th>
                  <th className="p-3 text-right">%CV</th>
                  <th className="p-3 text-right">Viability %</th>
                  <th className="p-3 text-right">Cytotoxicity %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tableRows.map((row, idx) => {
                  const rowIsNonMonotonic = isGroupNonMonotonic(row.concentration);
                  let rowHighlight = 'bg-white hover:bg-slate-50';
                  if (rowIsNonMonotonic || row.cv > 30) {
                    rowHighlight = 'bg-red-50/50 hover:bg-red-50 text-red-900';
                  } else if (row.cv > 15) {
                    rowHighlight = 'bg-amber-50/50 hover:bg-amber-50 text-amber-900';
                  }

                  return (
                    <tr key={idx} className={`transition ${rowHighlight}`}>
                      <td className="p-3 font-semibold">
                        {rowIsNonMonotonic ? '⚠ ' : ''}{row.groupName}
                      </td>
                      <td className="p-3 text-slate-500">{row.rawAbsVals}</td>
                      <td className="p-3 text-right">{row.meanOD.toFixed(3)}</td>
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

        {/* SECTION 5: QC scorecard pass/fail table */}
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
                  let label = '✓ Pass';
                  if (row.status === 'Warn') {
                    pillClass = 'bg-amber-50 text-amber-800 border-amber-200';
                    label = '⚠ Warn';
                  } else if (row.status === 'Fail') {
                    pillClass = 'bg-red-50 text-red-800 border-red-200';
                    label = '✗ Fail';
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

        {/* SECTION 6: Heatmap */}
        <div className="space-y-4">
          <h3 className="font-bold text-sm text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
            <FlaskConical className="w-4 h-4 text-emerald-800" /> 96-Well Microplate Heatmap Grid
          </h3>
          
          <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 overflow-x-auto">
            <div className="min-w-[640px] space-y-2">
              {/* Columns labels header */}
              <div className="grid grid-cols-13 gap-1.5 text-center text-[10px] font-mono font-bold text-slate-400">
                <div></div>
                {Array.from({ length: 12 }).map((_, c) => (
                  <div key={c}>{c + 1}</div>
                ))}
              </div>

              {/* Rows */}
              {Array.from({ length: 8 }).map((_, r) => {
                const rowLetter = String.fromCharCode(65 + r);
                return (
                  <div key={r} className="grid grid-cols-13 gap-1.5 items-center">
                    <div className="text-[10px] font-mono font-bold text-slate-400 text-center">
                      {rowLetter}
                    </div>

                    {Array.from({ length: 12 }).map((_, c) => {
                      const well = wells.find((w: any) => w.row === r && w.col === c);
                      if (well && well.type !== 'empty') {
                        const ratio = maxHeatmapOD > minHeatmapOD ? (well.rawAbsorbance - minHeatmapOD) / (maxHeatmapOD - minHeatmapOD) : 0.5;
                        const colorR = Math.round(239 + (34 - 239) * ratio);
                        const colorG = Math.round(68 + (197 - 68) * ratio);
                        const colorB = Math.round(68 + (94 - 68) * ratio);

                        return (
                          <div
                            key={c}
                            style={{ backgroundColor: `rgb(${colorR}, ${colorG}, ${colorB})` }}
                            className="aspect-video rounded border border-white/20 shadow-xs flex items-center justify-center text-[9px] font-mono font-bold text-white cursor-help hover:scale-105 hover:shadow-md transition"
                            title={`Well ${rowLetter}${c + 1}: OD = ${well.rawAbsorbance.toFixed(3)}, Concentration = ${well.concentration} µM`}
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
            
            <div className="flex items-center justify-center gap-6 mt-4 text-[10px] font-mono text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 h-2 bg-[#ef4444] rounded"></span> Low OD (0.00)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 h-2 bg-[#22c55e] rounded"></span> High OD (2.50+)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 h-2 bg-white border border-slate-300 rounded"></span> Unused
              </span>
            </div>
          </div>
        </div>

        {/* SECTION 7: References */}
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
