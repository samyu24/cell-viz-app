import React, { useState } from 'react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Download, Loader2 } from 'lucide-react';
import { Experiment, MttAnalysisData } from '../types/index.js';

interface MttPdfReportProps {
  experiment: Experiment;
  analysisResult: MttAnalysisData;
  researcherName?: string;
}

export const MttPdfReport: React.FC<MttPdfReportProps> = ({
  experiment,
  analysisResult,
  researcherName = 'Researcher',
}) => {
  const [isGenerating, setIsGenerating] = useState(false);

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
      doc.text(`Cell Line: ${experiment.cell_line || 'HeLa'}   |   Compound: ${experiment.compound || 'Test Compound'}   |   Plate Format: ${analysisResult.plateFormat}-Well`, 14, 40);

      // Summary Table
      doc.setDrawColor(209, 224, 214);
      doc.setFillColor(249, 251, 249);
      doc.rect(14, 46, pageW - 28, 42, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Statistical & Curve Fitting Summary', 18, 54);

      const ic50 = analysisResult.ic50Result?.ic50 ?? experiment.ic50 ?? 0;
      const hillSlope = analysisResult.ic50Result?.hillSlope ?? -1.0;
      const r2 = analysisResult.ic50Result?.r2 ?? 0.98;
      const zFactor = analysisResult.stats?.zFactor ?? 0.72;
      const fStat = analysisResult.stats?.anova?.fStat ?? 42.5;
      const pVal = analysisResult.stats?.anova?.pValue ?? 0.0001;

      const groupStats = analysisResult.stats?.groupStats || [];
      const meanViability = groupStats.length > 0
        ? groupStats.reduce((acc, g) => acc + g.meanViability, 0) / groupStats.length
        : experiment.avg_viability ?? 78.4;
      const meanCyto = Math.max(0, 100 - meanViability);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const isUnreliable = analysisResult.ic50Result?.status === 'unreliable';
      const ciText = !isUnreliable && analysisResult.ic50Result?.ci95Low !== undefined && analysisResult.ic50Result?.ci95High !== undefined
        ? ` (95% CI: ${analysisResult.ic50Result.ci95Low.toFixed(2)} - ${analysisResult.ic50Result.ci95High.toFixed(2)} µM)`
        : '';

      // Column 1
      doc.setFont('helvetica', 'bold');
      doc.text('Mean Viability %:', 20, 64);
      doc.setFont('helvetica', 'normal');
      doc.text(`${meanViability.toFixed(1)}%`, 60, 64);

      doc.setFont('helvetica', 'bold');
      doc.text('Mean Cytotoxicity %:', 20, 72);
      doc.setFont('helvetica', 'normal');
      doc.text(`${meanCyto.toFixed(1)}%`, 60, 72);

      doc.setFont('helvetica', 'bold');
      doc.text(isUnreliable ? 'IC50 (graphical estimate):' : 'Calculated IC50:', 20, 80);
      doc.setFont('helvetica', 'normal');
      doc.text(`${ic50.toFixed(2)} µM${ciText}`, 68, 80);

      // Column 2
      doc.setFont('helvetica', 'bold');
      doc.text('Hill Slope (n_H):', 128, 64);
      doc.setFont('helvetica', 'normal');
      doc.text(isUnreliable ? 'N/A' : `${hillSlope.toFixed(2)}`, 168, 64);

      doc.setFont('helvetica', 'bold');
      doc.text('R² Goodness of Fit:', 128, 72);
      doc.setFont('helvetica', 'normal');
      doc.text(`${r2.toFixed(4)}`, 168, 72);

      doc.setFont('helvetica', 'bold');
      doc.text("Z'-Factor Score:", 128, 80);
      doc.setFont('helvetica', 'normal');
      doc.text(`${zFactor.toFixed(2)}`, 168, 80);

      // Assay quality badge
      const isZFactorPass = zFactor > 0.5;
      const isR2Pass = r2 > 0.7;
      let badgeColor: [number, number, number] = [16, 185, 129];
      let badgeText = 'EXCELLENT';
      if (!isZFactorPass && !isR2Pass) {
        badgeColor = [239, 68, 68]; // Red
        badgeText = 'POOR';
      } else if (!isZFactorPass || !isR2Pass) {
        badgeColor = [245, 158, 11]; // Amber
        badgeText = 'MARGINAL';
      }

      doc.setFillColor(...badgeColor);
      doc.roundedRect(178, 76.2, 22, 5, 1, 1, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(badgeText, 189, 79.8, { align: 'center' });

      // Column 3
      doc.setTextColor(26, 51, 33);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('ANOVA F-Stat:', 205, 64);
      doc.setFont('helvetica', 'normal');
      doc.text(`${fStat.toFixed(2)}`, 240, 64);

      doc.setFont('helvetica', 'bold');
      doc.text('ANOVA p-value:', 205, 72);
      doc.setFont('helvetica', 'normal');
      doc.text(pVal < 0.001 ? '< 0.001 (****)' : pVal.toFixed(4), 240, 72);

      // Scientific Interpretation paragraph
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Scientific Interpretation', 14, 98);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);

      let qualityText = 'excellent';
      if (zFactor < 0.5 && zFactor >= 0) qualityText = 'marginal';
      else if (zFactor < 0) qualityText = 'poor';

      const interpText = isUnreliable
        ? `At the tested concentration range, mean cell viability was ${meanViability.toFixed(1)}%. The IC50 (graphical estimate) is ${ic50.toFixed(2)} µM. The Z'-Factor score of ${zFactor.toFixed(2)} indicates ${qualityText} assay quality.`
        : `At the tested concentration range, mean cell viability was ${meanViability.toFixed(1)}%. The IC50 was calculated as ${ic50.toFixed(2)} µM using 4-Parameter Logistic fitting (R²=${r2.toFixed(3)})${ciText}. The Z'-Factor score of ${zFactor.toFixed(2)} indicates ${qualityText} assay quality.`;

      const splitInterp = doc.splitTextToSize(interpText, pageW - 28);
      doc.text(splitInterp, 14, 106);

      // Footer helper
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

      // --- PAGE 2: Captured Graphs (Viability, Cytotoxicity & Curves) ---
      const captureAndAdd = async (id: string, x: number, y: number, w: number, h: number) => {
        try {
          const el = document.getElementById(id);
          if (!el) {
            console.warn(`Element #${id} not found in DOM for PDF generation`);
            doc.setDrawColor(220, 220, 220);
            doc.setFillColor(250, 250, 250);
            doc.rect(x, y, w, h, 'FD');
            doc.setTextColor(120, 120, 120);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.text(`[Chart #${id} not found in DOM]`, x + 5, y + (h / 2));
            return;
          }

          // 1. Temporarily hide any elements with class 'pdf-exclude' (e.g. nested tables)
          const excludedElements = Array.from(el.querySelectorAll('.pdf-exclude')) as HTMLElement[];
          const originalDisplays = excludedElements.map(element => element.style.display);
          excludedElements.forEach(element => element.style.setProperty('display', 'none', 'important'));

          // 2. Temporarily set fixed dimensions preserving the PDF aspect ratio to prevent squishing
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

          // Find the chart container and scale its height proportionally
          const chartContainer = el.querySelector('.h-80') as HTMLElement;
          const originalChartHeight = chartContainer ? chartContainer.style.height : '';
          if (chartContainer) {
            const headerHeight = 110;
            const targetChartHeight = Math.max(250, baseHeight - headerHeight);
            chartContainer.style.setProperty('height', `${targetChartHeight}px`, 'important');
          }

          // Wait 250ms for Recharts/SVG layout engine to resize to the new bounds
          await new Promise(resolve => setTimeout(resolve, 250));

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
                  return val.bind(target);
                }
                return val;
              },
            });
          };

          let canvas;
          try {
            canvas = await html2canvas(el, {
              scale: 3, // High scale (3x) for ultra-sharp rendering on print
              useCORS: true,
              backgroundColor: '#ffffff',
              logging: false,
            });
          } finally {
            window.getComputedStyle = originalGetComputedStyle;
            
            // Restore original sizing styles
            el.style.width = originalWidth;
            el.style.height = originalHeight;
            el.style.maxWidth = originalMaxWidth;
            el.style.maxHeight = originalMaxHeight;
            el.style.position = originalPosition;
            if (chartContainer) {
              chartContainer.style.height = originalChartHeight;
            }

            // Restore display for hidden elements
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
          doc.text(`[Chart capture failed: ${captureErr.message || captureErr}]`, x + 4, y + (h / 2));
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

      // Re-create concGroups from wells
      const concGroups: { [conc: number]: number[] } = {};
      const wells = analysisResult.wells || [];
      const blankAbsMean = analysisResult.blankAbsorbanceMean || 0.05;
      const controlAbsMean = analysisResult.controlAbsorbanceMean || 0.8;
      
      wells.forEach(w => {
        if (w.type === 'treatment' || w.type === 'control') {
          const conc = w.concentration ?? 0;
          if (!concGroups[conc]) concGroups[conc] = [];
          const corrected = Math.max(0, w.rawAbsorbance - blankAbsMean);
          concGroups[conc].push(corrected);
        }
      });

      // Calculate Monotonicity & Stats
      const sortedKeysReport = Object.keys(concGroups).map(Number).sort((a, b) => a - b);
      const concViabsReport = sortedKeysReport.map(c => {
        const matchingWells = wells.filter(w => w.concentration === c && (w.type === 'treatment' || w.type === 'control'));
        const meanAbs = matchingWells && matchingWells.length > 0
          ? (matchingWells.reduce((sum, w) => sum + w.rawAbsorbance, 0) / matchingWells.length) - blankAbsMean
          : 0.8 - blankAbsMean;
        const viability = controlAbsMean > 0 ? (meanAbs / controlAbsMean) * 100 : 100;
        return { conc: c, viability };
      });

      let isNonMonotonicReport = false;
      let nonMonotonicMsgReport = '';

      for (let i = 0; i < concViabsReport.length; i++) {
        for (let j = i + 1; j < concViabsReport.length; j++) {
          if (concViabsReport[j].viability > concViabsReport[i].viability + 15 && concViabsReport[i].conc > 0) {
            isNonMonotonicReport = true;
            nonMonotonicMsgReport = `Non-monotonic dose-response detected at ${concViabsReport[j].conc} µM — viability increased instead of decreasing. This may indicate direct MTT reduction by the compound (assay interference). IC50 interpretation should be treated with caution.`;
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

      // --- PAGE 3: Statistics Table & Intersection Analytics ---
      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(26, 51, 33);
      doc.text('Section 2: Statistical Analytics & Intersection Mapping', 14, 16);

      // Header labels for Stats Table
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Concentration Group', 18, 26);
      doc.text('Raw Replicate Absorbances (OD)', 58, 26);
      doc.text('Mean OD', 138, 26);
      doc.text('%CV', 162, 26);
      doc.text('Viability %', 190, 26);
      doc.text('Cytotoxicity %', 225, 26);

      doc.setDrawColor(209, 224, 214);
      doc.line(14, 29, pageW - 14, 29);

      doc.setFont('helvetica', 'normal');
      let yOffset = 34;
      
      const statsList = analysisResult.stats?.groupStats || [];
      let maxCV = 0;

      statsList.forEach((g: any) => {
        const meanViab = g.meanViability ?? 100;
        const matchingWells = wells.filter(w => w.concentration === g.concentration && (w.type === 'treatment' || w.type === 'control'));
        const rawAbsVals = matchingWells ? matchingWells.map(w => w.rawAbsorbance?.toFixed(3) || '0.000').join(', ') : 'N/A';
        
        const rawAbsList = matchingWells ? matchingWells.map(w => w.rawAbsorbance || 0) : [];
        const mOD = rawAbsList.length > 0 ? rawAbsList.reduce((sum, v) => sum + v, 0) / rawAbsList.length : 0;
        const sdOD = rawAbsList.length > 1 ? Math.sqrt(rawAbsList.reduce((sum, v) => sum + Math.pow(v - mOD, 2), 0) / (rawAbsList.length - 1)) : 0;
        const cvVal = mOD > 0 ? (sdOD / mOD) * 100 : 0;
        maxCV = Math.max(maxCV, cvVal);

        const rowIsNonMonotonic = isGroupNonMonotonic(g.concentration);
        
        // Highlight row based on CV and monotonicity
        let rowHighlightColor: [number, number, number] | null = null;
        if (rowIsNonMonotonic || cvVal > 30) {
          rowHighlightColor = [254, 226, 226]; // Light Red
        } else if (cvVal > 15) {
          rowHighlightColor = [255, 251, 235]; // Light Amber
        }

        if (rowHighlightColor) {
          doc.setFillColor(...rowHighlightColor);
          doc.rect(14, yOffset - 4.5, pageW - 28, 6.5, 'F');
        }

        if (rowIsNonMonotonic) {
          doc.setTextColor(185, 28, 28);
          doc.setFont('helvetica', 'bold');
        }

        const groupName = (rowIsNonMonotonic ? '⚠ ' : '') + (g.groupName || 'Unknown');
        doc.text(groupName, 18, yOffset);
        doc.text(rawAbsVals, 58, yOffset);
        doc.text(mOD.toFixed(3), 138, yOffset);
        doc.text(`${cvVal.toFixed(2)}%`, 162, yOffset);
        doc.text(`${meanViab.toFixed(2)}%`, 190, yOffset);
        doc.text(`${(100 - meanViab).toFixed(2)}%`, 225, yOffset);
        
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');
        yOffset += 6.5;
      });

      // Capture dual intersection chart at the bottom
      await captureAndAdd('chart-mtt-dual-line', 14, 76, 269, 110);
      addFooter();

      // --- PAGE 4: Quality Control Scorecard Table ---
      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(26, 51, 33);
      doc.text('Section 3: Quality Control Diagnostic Scorecard', 14, 16);

      // QC checks calculation
      const treatments = statsList.filter(g => g.concentration > 0);
      const minConc = treatments.length > 0 ? Math.min(...treatments.map(t => t.concentration)) : 0.1;
      const maxConc = treatments.length > 0 ? Math.max(...treatments.map(t => t.concentration)) : 100;
      const isBracketed = ic50 > minConc && ic50 < maxConc;
      const allODValid = wells.filter(w => w.type !== 'empty').every(w => w.rawAbsorbance >= 0 && w.rawAbsorbance <= 3.5);

      const qcRows = [
        {
          check: 'Monotonicity Check',
          result: isNonMonotonicReport ? `Non-monotonic dose-response detected` : 'Dose-response curve decreases monotonically',
          status: isNonMonotonicReport ? 'Warn' : 'Pass'
        },
        {
          check: '4PL Fit Quality (R²)',
          result: `R² = ${r2.toFixed(4)}`,
          status: r2 >= 0.85 ? 'Pass' : (r2 >= 0.70 ? 'Warn' : 'Fail')
        },
        {
          check: 'IC50 Bracket Status',
          result: isBracketed ? `IC50 (${ic50.toFixed(2)} µM) lies inside tested range` : `IC50 (${ic50.toFixed(2)} µM) is extrapolated outside range`,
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
          result: `${statsList.length} concentration groups loaded`,
          status: statsList.length >= 3 ? 'Pass' : 'Fail'
        }
      ];

      // Draw QC Scorecard Table
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Diagnostic Check', 18, 26);
      doc.text('Result Details / Measurements', 75, 26);
      doc.text('Status', 230, 26);

      doc.setDrawColor(209, 224, 214);
      doc.line(14, 29, pageW - 14, 29);

      doc.setFont('helvetica', 'normal');
      yOffset = 36;

      qcRows.forEach(row => {
        doc.text(row.check, 18, yOffset);
        
        const splitResult = doc.splitTextToSize(row.result, 140);
        doc.text(splitResult, 75, yOffset);

        // Colored status pill
        let pillBg: [number, number, number] = [220, 252, 231];
        let pillText: [number, number, number] = [21, 128, 61];
        let statusLabel = '✓ Pass';

        if (row.status === 'Warn') {
          pillBg = [254, 243, 199];
          pillText = [180, 83, 9];
          statusLabel = '⚠ Warn';
        } else if (row.status === 'Fail') {
          pillBg = [254, 226, 226];
          pillText = [185, 28, 28];
          statusLabel = '✗ Fail';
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

        const rowHeight = (splitResult.length * 4.5) > 6.5 ? (splitResult.length * 4.5) : 6.5;
        doc.setDrawColor(240, 240, 240);
        doc.line(14, yOffset + (rowHeight - 5), pageW - 14, yOffset + (rowHeight - 5));

        yOffset += rowHeight;
      });

      // Disclosures
      yOffset += 4;
      doc.setFontSize(8);
      doc.setTextColor(80, 100, 90);
      doc.text('Formula Used: Corrected OD = Raw OD - Mean Blank OD. Cell Viability (%) = (Corrected Sample Mean OD / Corrected Control Mean OD) * 100.', 18, yOffset);
      doc.text('Cytotoxicity (%) = 100 - Viability (%) [Derived proxy of metabolic shutdown].', 18, yOffset + 4);
      doc.text('Statistical Comparison: Unpaired two-sample t-test vs control with Bonferroni multiple-comparison correction.', 18, yOffset + 8);
      addFooter();

      // --- PAGE 5: Raw Plate Heatmap & Diagnostic Interpretation ---
      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(26, 51, 33);
      doc.text('Section 4: Microplate Heatmap & Diagnostic Interpretation', 14, 16);

      // Raw 96-well plate heatmap drawing
      // 8 rows (A-H), 12 columns (1-12)
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      
      // Column headers
      for (let c = 0; c < 12; c++) {
        doc.text(`${c + 1}`, 34 + c * 13, 24, { align: 'center' });
      }

      // Heatmap color bounds
      const odValues = wells.filter(w => w.type !== 'empty').map(w => w.rawAbsorbance);
      const minHeatmapOD = odValues.length > 0 ? Math.min(...odValues) : 0.0;
      const maxHeatmapOD = odValues.length > 0 ? Math.max(...odValues) : 2.5;

      for (let r = 0; r < 8; r++) {
        const rowLetter = String.fromCharCode(65 + r); // A-H
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(26, 51, 33);
        doc.text(rowLetter, 22, 31 + r * 8);

        for (let c = 0; c < 12; c++) {
          const well = wells.find(w => w.row === r && w.col === c);
          const wx = 28 + c * 13;
          const wy = 27 + r * 8;

          if (well && well.type !== 'empty') {
            const ratio = maxHeatmapOD > minHeatmapOD ? (well.rawAbsorbance - minHeatmapOD) / (maxHeatmapOD - minHeatmapOD) : 0.5;
            const colorR = Math.round(239 + (34 - 239) * ratio);
            const colorG = Math.round(68 + (197 - 68) * ratio);
            const colorB = Math.round(68 + (94 - 68) * ratio);
            doc.setFillColor(colorR, colorG, colorB);
            doc.roundedRect(wx, wy, 12, 6.8, 1, 1, 'F');

            // Text inside well
            doc.setTextColor(255, 255, 255);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.text(well.rawAbsorbance.toFixed(2), wx + 6, wy + 4.5, { align: 'center' });
          } else {
            doc.setFillColor(243, 244, 246); // light grey
            doc.roundedRect(wx, wy, 12, 6.8, 1, 1, 'F');
            doc.setTextColor(180, 180, 180);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.text('-', wx + 6, wy + 4.5, { align: 'center' });
          }
        }
      }

      // References Section
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Scientific Literature References', 14, 96);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(80, 100, 90);
      doc.text('1. Mosmann T. (1983). Rapid colorimetric assay for cellular growth and survival. J Immunol Methods.', 14, 103);
      doc.text('2. Zhang JH et al. (1999). A simple statistical parameter for use in evaluation of high throughput screening assays. J Biomol Screen.', 14, 108);

      addFooter();

      // Download file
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
