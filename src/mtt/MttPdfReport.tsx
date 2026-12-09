import React, { useState } from 'react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Download, Loader2 } from 'lucide-react';
import { Experiment, MttAnalysisData } from '../types/index.js';

interface MttPdfReportProps {
  experiment: Experiment;
  analysisResult: MttAnalysisData;
  researcherName?: string;
  unit?: string;
}

export const MttPdfReport: React.FC<MttPdfReportProps> = ({
  experiment,
  analysisResult,
  researcherName = 'Researcher',
  unit,
}) => {
  const [isGenerating, setIsGenerating] = useState(false);

  const resolvedUnit =
    unit || analysisResult.concentrationUnit || experiment.concentration_unit || 'µM';

  const handleDownloadPdf = async () => {
    setIsGenerating(true);
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const pageW = doc.internal.pageSize.getWidth(); // 297 mm
      const pageH = doc.internal.pageSize.getHeight(); // 210 mm

      // --- PAGE 1: Header, Summary Table & Interpretation ---
      doc.setFillColor(13, 31, 19); // #0d1f13
      doc.rect(0, 0, pageW, 24, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text('CellViz Pro — MTT Cell Viability Analysis Report', 14, 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Generated: ${new Date().toLocaleDateString()} | Researcher: ${researcherName}`, 14, 19);

      // Metadata box
      doc.setTextColor(26, 51, 33);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(`Experiment: ${experiment.title || 'MTT Cytotoxicity Assay'}`, 14, 34);

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `Cell Line: ${experiment.cell_line || 'HeLa'}   |   Compound: ${experiment.compound || 'Test Compound'}   |   Unit: ${resolvedUnit}   |   Plate Format: ${analysisResult.plateFormat}-Well`,
        14,
        40
      );

      // Summary Table
      doc.setDrawColor(209, 224, 214);
      doc.setFillColor(249, 251, 249);
      doc.rect(14, 46, pageW - 28, 42, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Statistical & Curve Fitting Summary', 18, 54);

      const ic50Val = analysisResult.ic50Result?.ic50 ?? null;
      const hillSlope = analysisResult.ic50Result?.hillSlope ?? null;
      const r2 = analysisResult.ic50Result?.r2 ?? 0;
      const zFactor = analysisResult.stats?.zFactor ?? 0;
      const fStat = analysisResult.stats?.anova?.fStat ?? 0;
      const pVal = analysisResult.stats?.anova?.pValue ?? 1;

      const groupStats = analysisResult.stats?.groupStats || [];
      const treatedGroups = groupStats.filter((g) => g.concentration > 0);
      const meanSource = treatedGroups.length > 0 ? treatedGroups : groupStats;
      const meanViability =
        meanSource.length > 0
          ? meanSource.reduce((acc, g) => acc + g.meanViability, 0) / meanSource.length
          : 0;
      const meanCyto = 100 - meanViability;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const isIc50Calculable =
        !analysisResult.validationError &&
        analysisResult.ic50Result?.calculable !== false &&
        analysisResult.ic50Result?.status !== 'unreliable' &&
        ic50Val !== null;

      const ciText =
        isIc50Calculable &&
        analysisResult.ic50Result?.ci95Low !== null &&
        analysisResult.ic50Result?.ci95Low !== undefined &&
        analysisResult.ic50Result?.ci95High !== null &&
        analysisResult.ic50Result?.ci95High !== undefined
          ? ` (95% CI: ${analysisResult.ic50Result.ci95Low.toFixed(3)} - ${analysisResult.ic50Result.ci95High.toFixed(3)} ${resolvedUnit})`
          : '';

      // Column 1
      doc.setFont('helvetica', 'bold');
      doc.text('Mean Treated Viability:', 20, 64);
      doc.setFont('helvetica', 'normal');
      doc.text(`${meanViability.toFixed(2)}%`, 64, 64);

      doc.setFont('helvetica', 'bold');
      doc.text('Mean Cytotoxicity:', 20, 72);
      doc.setFont('helvetica', 'normal');
      doc.text(`${meanCyto.toFixed(2)}%`, 64, 72);

      doc.setFont('helvetica', 'bold');
      doc.text('Calculated IC50:', 20, 80);
      doc.setFont('helvetica', 'normal');
      doc.text(
        isIc50Calculable && ic50Val !== null
          ? `${ic50Val.toFixed(3)} ${resolvedUnit}${ciText}`
          : 'Not Calculable (insufficient fit)',
        64,
        80
      );

      // Column 2
      doc.setFont('helvetica', 'bold');
      doc.text('Hill Slope (n_H):', 138, 64);
      doc.setFont('helvetica', 'normal');
      doc.text(isIc50Calculable && hillSlope !== null ? `${hillSlope.toFixed(2)}` : 'N/A', 175, 64);

      doc.setFont('helvetica', 'bold');
      doc.text('R² Goodness of Fit:', 138, 72);
      doc.setFont('helvetica', 'normal');
      doc.text(isIc50Calculable ? `${r2.toFixed(4)}` : 'N/A', 175, 72);

      doc.setFont('helvetica', 'bold');
      doc.text("Z'-Factor Score:", 138, 80);
      doc.setFont('helvetica', 'normal');
      doc.text(`${zFactor.toFixed(3)}`, 175, 80);

      const isZFactorPass = zFactor > 0.5;
      const isR2Pass = isIc50Calculable && r2 >= 0.7;
      let badgeColor: [number, number, number] = [16, 185, 129];
      let badgeText = 'EXCELLENT';
      if (!isZFactorPass && !isR2Pass) {
        badgeColor = [239, 68, 68];
        badgeText = 'POOR';
      } else if (!isZFactorPass || !isR2Pass) {
        badgeColor = [245, 158, 11];
        badgeText = 'MARGINAL';
      }

      doc.setFillColor(...badgeColor);
      doc.roundedRect(190, 76.2, 22, 5, 1, 1, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(badgeText, 201, 79.8, { align: 'center' });

      // Column 3
      doc.setTextColor(26, 51, 33);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('ANOVA F-Stat:', 218, 64);
      doc.setFont('helvetica', 'normal');
      doc.text(`${fStat.toFixed(3)}`, 252, 64);

      doc.setFont('helvetica', 'bold');
      doc.text('ANOVA p-value:', 218, 72);
      doc.setFont('helvetica', 'normal');
      doc.text(pVal < 0.001 ? '< 0.001' : pVal.toFixed(4), 252, 72);

      // Scientific Interpretation paragraph
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Scientific Interpretation', 14, 98);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);

      let qualityText = 'excellent';
      if (zFactor < 0.5 && zFactor >= 0) qualityText = 'marginal';
      else if (zFactor < 0) qualityText = 'poor';

      const blankAbsMean = analysisResult.blankAbsorbanceMean ?? 0;
      const controlCorrectedMean = analysisResult.controlAbsorbanceMean ?? 0;

      const interpText =
        isIc50Calculable && ic50Val !== null
          ? `After blank subtraction (Mean Blank = ${blankAbsMean.toFixed(4)} OD; Corrected Control = ${controlCorrectedMean.toFixed(4)} OD), mean treated viability across tested doses was ${meanViability.toFixed(2)}%. The IC50 was calculated as ${ic50Val.toFixed(3)} ${resolvedUnit} using 4-Parameter Logistic fitting (R² = ${r2.toFixed(4)})${ciText}. The Z'-Factor score of ${zFactor.toFixed(3)} indicates ${qualityText} assay quality.`
          : `After blank subtraction (Mean Blank = ${blankAbsMean.toFixed(4)} OD; Corrected Control = ${controlCorrectedMean.toFixed(4)} OD), mean treated viability was ${meanViability.toFixed(2)}%. IC50 could not be reliably calculated: ${analysisResult.ic50Result?.message || 'insufficient dose-response data or poor 4-PL convergence'}. The Z'-Factor score is ${zFactor.toFixed(3)}.`;

      const splitInterp = doc.splitTextToSize(interpText, pageW - 28);
      doc.text(splitInterp, 14, 106);

      const addFooter = () => {
        doc.setDrawColor(209, 224, 214);
        doc.line(14, pageH - 14, pageW - 14, pageH - 14);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(141, 164, 148);
        doc.text('Generated by CellViz Pro | Saveetha School of Engineering', 14, pageH - 8);
        doc.text(`Page ${doc.getNumberOfPages()}`, pageW - 28, pageH - 8);
      };

      addFooter();

      // --- PAGE 2: Captured Graphs ---
      const captureAndAdd = async (id: string, x: number, y: number, w: number, h: number) => {
        try {
          const el = document.getElementById(id);
          if (!el) {
            doc.setDrawColor(220, 220, 220);
            doc.setFillColor(250, 250, 250);
            doc.rect(x, y, w, h, 'FD');
            doc.setTextColor(120, 120, 120);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.text(`[Chart #${id} not found in DOM]`, x + 5, y + h / 2);
            return;
          }

          const excludedElements = Array.from(el.querySelectorAll('.pdf-exclude')) as HTMLElement[];
          const originalDisplays = excludedElements.map((element) => element.style.display);
          excludedElements.forEach((element) => element.style.setProperty('display', 'none', 'important'));

          const originalWidth = el.style.width;
          const originalHeight = el.style.height;
          const originalMaxWidth = el.style.maxWidth;
          const originalMaxHeight = el.style.maxHeight;
          const originalPosition = el.style.position;

          const baseWidth = 1200;
          const aspectRatio = w / h;
          const baseHeight = baseWidth / aspectRatio;

          el.style.setProperty('width', `${baseWidth}px`, 'important');
          el.style.setProperty('height', `${baseHeight}px`, 'important');
          el.style.setProperty('max-width', `${baseWidth}px`, 'important');
          el.style.setProperty('max-height', `${baseHeight}px`, 'important');
          el.style.setProperty('position', 'relative', 'important');

          const chartContainer = el.querySelector('.h-80') as HTMLElement;
          const originalChartHeight = chartContainer ? chartContainer.style.height : '';
          if (chartContainer) {
            const headerHeight = 110;
            const targetChartHeight = Math.max(250, baseHeight - headerHeight);
            chartContainer.style.setProperty('height', `${targetChartHeight}px`, 'important');
          }

          await new Promise((resolve) => setTimeout(resolve, 250));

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
              scale: 3,
              useCORS: true,
              backgroundColor: '#ffffff',
              logging: false,
            });
          } finally {
            window.getComputedStyle = originalGetComputedStyle;
            el.style.width = originalWidth;
            el.style.height = originalHeight;
            el.style.maxWidth = originalMaxWidth;
            el.style.maxHeight = originalMaxHeight;
            el.style.position = originalPosition;
            if (chartContainer) {
              chartContainer.style.height = originalChartHeight;
            }
            excludedElements.forEach((element, i) => {
              element.style.display = originalDisplays[i];
            });
          }

          const imgData = canvas.toDataURL('image/png');
          doc.addImage(imgData, 'PNG', x, y, w, h);
        } catch (captureErr: any) {
          console.error(`Failed to capture chart ${id}:`, captureErr);
          doc.setDrawColor(240, 200, 200);
          doc.setFillColor(254, 242, 242);
          doc.rect(x, y, w, h, 'FD');
          doc.setTextColor(185, 28, 28);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.text(`[Chart capture failed: ${captureErr.message || captureErr}]`, x + 4, y + h / 2);
        }
      };

      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(26, 51, 33);
      doc.text('Section 1: Viability, Cytotoxicity & Dose-Response Profiles', 14, 16);

      await captureAndAdd('chart-mtt-viability-bar', 14, 22, 130, 80);
      await captureAndAdd('chart-mtt-cytotoxicity-bar', 152, 22, 130, 80);
      await captureAndAdd('chart-mtt-dose-response', 14, 108, 130, 80);
      await captureAndAdd('chart-mtt-mean-sd', 152, 108, 130, 80);
      addFooter();

      const wells = analysisResult.wells || [];
      const sortedKeysReport = [...groupStats].map((g) => g.concentration).sort((a, b) => a - b);
      const concViabsReport = sortedKeysReport.map((c) => {
        const g = groupStats.find((item) => item.concentration === c);
        return { conc: c, viability: g?.meanViability ?? 0 };
      });

      let isNonMonotonicReport = Boolean(analysisResult.isNonMonotonic);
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
        const thisGroup = concViabsReport.find((cv) => cv.conc === cVal);
        if (!thisGroup) return false;
        return !!concViabsReport.find(
          (cv) => cv.conc > 0 && cv.conc < cVal && cv.viability < thisGroup.viability - 15
        );
      };

      // --- PAGE 3: Statistics Table ---
      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(26, 51, 33);
      doc.text('Section 2: Statistical Analytics & Blank-Corrected Measurements', 14, 16);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(`Conc. (${resolvedUnit})`, 18, 26);
      doc.text('Raw Replicate ODs', 55, 26);
      doc.text('Corr. Mean OD', 132, 26);
      doc.text('%CV', 164, 26);
      doc.text('Viability %', 190, 26);
      doc.text('Cytotoxicity %', 225, 26);

      doc.setDrawColor(209, 224, 214);
      doc.line(14, 29, pageW - 14, 29);

      doc.setFont('helvetica', 'normal');
      let yOffset = 34;

      let maxCV = 0;
      const sortedStatsList = [...groupStats].sort((a, b) => a.concentration - b.concentration);

      sortedStatsList.forEach((g: any) => {
        const meanViab = g.meanViability ?? 0;
        const meanCytoRow = g.meanCytotoxicity ?? 100 - meanViab;
        const matchingWells = wells.filter((w) =>
          g.concentration === 0
            ? w.type === 'control' && w.notes !== 'excluded'
            : w.type === 'treatment' && w.concentration === g.concentration && w.notes !== 'excluded'
        );
        const rawAbsVals =
          matchingWells.length > 0
            ? matchingWells.map((w) => w.rawAbsorbance?.toFixed(3) || '0.000').join(', ')
            : 'N/A';

        const corrList = matchingWells.map((w) => (w.rawAbsorbance ?? 0) - blankAbsMean);
        const corrMean = g.meanOD !== undefined ? g.meanOD : corrList.length > 0 ? corrList.reduce((s, v) => s + v, 0) / corrList.length : 0;
        const corrSD =
          g.sdOD !== undefined
            ? g.sdOD
            : corrList.length > 1
            ? Math.sqrt(corrList.reduce((s, v) => s + Math.pow(v - corrMean, 2), 0) / (corrList.length - 1))
            : 0;
        const cvVal = Math.abs(corrMean) > 0 ? (corrSD / Math.abs(corrMean)) * 100 : 0;
        maxCV = Math.max(maxCV, cvVal);

        const rowIsNonMonotonic = isGroupNonMonotonic(g.concentration);
        let rowHighlightColor: [number, number, number] | null = null;
        if (rowIsNonMonotonic || cvVal > 30) {
          rowHighlightColor = [254, 226, 226];
        } else if (cvVal > 15) {
          rowHighlightColor = [255, 251, 235];
        }

        if (rowHighlightColor) {
          doc.setFillColor(...rowHighlightColor);
          doc.rect(14, yOffset - 4.5, pageW - 28, 6.5, 'F');
        }

        if (rowIsNonMonotonic) {
          doc.setTextColor(185, 28, 28);
          doc.setFont('helvetica', 'bold');
        }

        const labelText =
          g.concentration === 0 ? `Control (0 ${resolvedUnit})` : `${g.concentration} ${resolvedUnit}`;
        const groupName = (rowIsNonMonotonic ? '! ' : '') + labelText;
        doc.text(groupName, 18, yOffset);
        doc.text(rawAbsVals, 55, yOffset);
        doc.text(corrMean.toFixed(4), 132, yOffset);
        doc.text(`${cvVal.toFixed(2)}%`, 164, yOffset);
        doc.text(`${meanViab.toFixed(2)}%`, 190, yOffset);
        doc.text(`${meanCytoRow.toFixed(2)}%`, 225, yOffset);

        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');
        yOffset += 6.5;
      });

      await captureAndAdd('chart-mtt-dual-line', 14, Math.max(82, yOffset + 6), 269, 105);
      addFooter();

      // --- PAGE 4: QC Scorecard Table ---
      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(26, 51, 33);
      doc.text('Section 3: Quality Control Diagnostic Scorecard', 14, 16);

      const treatments = sortedStatsList.filter((g) => g.concentration > 0);
      const minConc = treatments.length > 0 ? Math.min(...treatments.map((t) => t.concentration)) : 0;
      const maxConc = treatments.length > 0 ? Math.max(...treatments.map((t) => t.concentration)) : 0;
      const isBracketed = isIc50Calculable && ic50Val !== null && ic50Val >= minConc && ic50Val <= maxConc;
      const allODValid = wells
        .filter((w) => w.type !== 'empty')
        .every((w) => w.rawAbsorbance >= 0 && w.rawAbsorbance <= 4.0);

      const qcRows = [
        {
          check: 'Monotonicity Check',
          result: isNonMonotonicReport
            ? 'Non-monotonic dose-response variation detected (raw values preserved)'
            : 'Dose-response curve decreases monotonically',
          status: isNonMonotonicReport ? 'Warn' : 'Pass',
        },
        {
          check: '4PL Fit Quality (R²)',
          result: isIc50Calculable ? `R² = ${r2.toFixed(4)}` : 'Fit unreliable / not calculable',
          status: !isIc50Calculable ? 'Fail' : r2 >= 0.85 ? 'Pass' : 'Warn',
        },
        {
          check: 'IC50 Bracket Status',
          result:
            isIc50Calculable && ic50Val !== null
              ? isBracketed
                ? `IC50 (${ic50Val.toFixed(3)} ${resolvedUnit}) lies inside tested range (${minConc}–${maxConc} ${resolvedUnit})`
                : `IC50 (${ic50Val.toFixed(3)} ${resolvedUnit}) lies outside tested range`
              : 'IC50 could not be reliably estimated',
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
          result: `${treatments.length} treatment concentration group(s) loaded (${resolvedUnit})`,
          status: treatments.length >= 3 ? 'Pass' : 'Fail',
        },
      ];

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Diagnostic Check', 18, 26);
      doc.text('Result Details / Measurements', 75, 26);
      doc.text('Status', 230, 26);

      doc.setDrawColor(209, 224, 214);
      doc.line(14, 29, pageW - 14, 29);

      doc.setFont('helvetica', 'normal');
      yOffset = 36;

      qcRows.forEach((row) => {
        doc.text(row.check, 18, yOffset);
        const splitResult = doc.splitTextToSize(row.result, 140);
        doc.text(splitResult, 75, yOffset);

        let pillBg: [number, number, number] = [220, 252, 231];
        let pillText: [number, number, number] = [21, 128, 61];
        let statusLabel = 'Pass';

        if (row.status === 'Warn') {
          pillBg = [254, 243, 199];
          pillText = [180, 83, 9];
          statusLabel = 'Warn';
        } else if (row.status === 'Fail') {
          pillBg = [254, 226, 226];
          pillText = [185, 28, 28];
          statusLabel = 'Fail';
        }

        doc.setFillColor(...pillBg);
        doc.roundedRect(228, yOffset - 3.8, 22, 5.2, 1, 1, 'F');
        doc.setTextColor(...pillText);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.text(statusLabel, 239, yOffset - 0.2, { align: 'center' });

        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);

        const rowHeight = splitResult.length * 4.5 > 6.5 ? splitResult.length * 4.5 : 6.5;
        doc.setDrawColor(240, 240, 240);
        doc.line(14, yOffset + (rowHeight - 5), pageW - 14, yOffset + (rowHeight - 5));
        yOffset += rowHeight;
      });

      yOffset += 4;
      doc.setFontSize(8);
      doc.setTextColor(80, 100, 90);
      doc.text(
        `Formula Used: Corrected Sample OD = Sample OD - Blank OD; Corrected Control OD = Control OD - Blank OD (Blank = ${blankAbsMean.toFixed(4)} OD).`,
        18,
        yOffset
      );
      doc.text(
        'Cell Viability (%) = (Corrected Sample OD / Corrected Control OD) * 100; Cytotoxicity (%) = 100 - Viability (%).',
        18,
        yOffset + 4
      );
      doc.text(
        'Statistical Comparison: Unpaired two-sample t-test vs. control with Bonferroni multiple-comparison correction.',
        18,
        yOffset + 8
      );
      addFooter();

      // --- PAGE 5: Raw Plate Heatmap ---
      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(26, 51, 33);
      doc.text('Section 4: Microplate Raw OD Heatmap & Literature References', 14, 16);

      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      for (let c = 0; c < 12; c++) {
        doc.text(`${c + 1}`, 34 + c * 13, 24, { align: 'center' });
      }

      const odValues = wells.filter((w) => w.type !== 'empty').map((w) => w.rawAbsorbance);
      const minHeatmapOD = odValues.length > 0 ? Math.min(...odValues) : 0.0;
      const maxHeatmapOD = odValues.length > 0 ? Math.max(...odValues) : 2.5;

      for (let r = 0; r < 8; r++) {
        const rowLetter = String.fromCharCode(65 + r);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(26, 51, 33);
        doc.text(rowLetter, 22, 31 + r * 8);

        for (let c = 0; c < 12; c++) {
          const well = wells.find((w) => w.row === r && w.col === c);
          const wx = 28 + c * 13;
          const wy = 27 + r * 8;

          if (well && well.type !== 'empty') {
            const ratio =
              maxHeatmapOD > minHeatmapOD
                ? (well.rawAbsorbance - minHeatmapOD) / (maxHeatmapOD - minHeatmapOD)
                : 0.5;
            const colorR = Math.round(239 + (34 - 239) * ratio);
            const colorG = Math.round(68 + (197 - 68) * ratio);
            const colorB = Math.round(68 + (94 - 68) * ratio);
            doc.setFillColor(colorR, colorG, colorB);
            doc.roundedRect(wx, wy, 12, 6.8, 1, 1, 'F');

            doc.setTextColor(255, 255, 255);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.text(well.rawAbsorbance.toFixed(2), wx + 6, wy + 4.5, { align: 'center' });
          } else {
            doc.setFillColor(243, 244, 246);
            doc.roundedRect(wx, wy, 12, 6.8, 1, 1, 'F');
            doc.setTextColor(180, 180, 180);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.text('-', wx + 6, wy + 4.5, { align: 'center' });
          }
        }
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(26, 51, 33);
      doc.text('Scientific Literature References', 14, 96);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(80, 100, 90);
      doc.text('1. Mosmann T. (1983). Rapid colorimetric assay for cellular growth and survival. J Immunol Methods.', 14, 103);
      doc.text(
        '2. Zhang JH et al. (1999). A simple statistical parameter for use in evaluation of high throughput screening assays. J Biomol Screen.',
        14,
        108
      );

      addFooter();

      const safeTitle = (experiment.title || 'MTT_Report').replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`${safeTitle}_MTT_Report.pdf`);
    } catch (e: any) {
      console.error('Failed to generate MTT PDF report:', e);
      alert(`Could not generate PDF report: ${e.message || e}`);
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
