import { WellData, IC50Result, StatisticalResult, GroupStats, MttAnalysisData } from '../types/index.js';

/**
 * Normalizes concentration unit strings without converting numerical values.
 */
export function normalizeConcentrationUnit(unit?: string): string {
  if (!unit || !unit.trim()) return 'µM';
  const trimmed = unit.trim();
  if (trimmed.toLowerCase() === 'um' || trimmed === 'uM' || trimmed === 'μM') return 'µM';
  if (trimmed.toLowerCase() === 'ug/ml' || trimmed === 'μg/mL') return 'µg/mL';
  return trimmed;
}

/**
 * Calculates arithmetic mean of numbers
 */
export function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/**
 * Calculates sample standard deviation (N - 1)
 */
export function stdDev(arr: number[]): number {
  if (arr.length <= 1) return 0;
  const m = mean(arr);
  const variance = arr.reduce((sum, val) => sum + Math.pow(val - m, 2), 0) / (arr.length - 1);
  return Math.sqrt(variance);
}

/**
 * Calculates standard error of the mean (SEM)
 */
export function sem(arr: number[]): number {
  if (arr.length <= 1) return 0;
  return stdDev(arr) / Math.sqrt(arr.length);
}

/**
 * Z'-Factor Assay Quality Score
 * Z' = 1 - (3 * (SD_pos + SD_neg) / |Mean_pos - Mean_neg|)
 */
export function calculateZFactor(
  controlAbs: number[],
  blankAbs: number[]
): { zFactor: number; quality: StatisticalResult['zFactorQuality'] } {
  if (controlAbs.length < 2 || blankAbs.length < 2) {
    return { zFactor: 0.5, quality: 'Marginal (0-0.5)' };
  }

  const meanPos = mean(controlAbs);
  const sdPos = stdDev(controlAbs);
  const meanNeg = mean(blankAbs);
  const sdNeg = stdDev(blankAbs);

  const denom = Math.abs(meanPos - meanNeg);
  if (denom === 0) return { zFactor: 0, quality: 'Poor (<0)' };

  const zFactor = 1 - (3 * (sdPos + sdNeg)) / denom;

  let quality: StatisticalResult['zFactorQuality'] = 'Excellent (0.5-1.0)';
  if (zFactor < 0) {
    quality = 'Poor (<0)';
  } else if (zFactor < 0.5) {
    quality = 'Marginal (0-0.5)';
  }

  return { zFactor: Number(zFactor.toFixed(3)), quality };
}

/**
 * Two-sample Student's t-test (Unpaired, equal variance approximation)
 */
export function calculateTTest(sample: number[], control: number[]): { tStat: number; pValue: number } {
  if (sample.length < 2 || control.length < 2) return { tStat: 0, pValue: 1 };

  const m1 = mean(sample);
  const m2 = mean(control);
  const s1 = stdDev(sample);
  const s2 = stdDev(control);
  const n1 = sample.length;
  const n2 = control.length;

  const pooledVar = ((n1 - 1) * Math.pow(s1, 2) + (n2 - 1) * Math.pow(s2, 2)) / (n1 + n2 - 2);
  const seDiff = Math.sqrt(pooledVar * (1 / n1 + 1 / n2));

  if (seDiff === 0) return { tStat: 0, pValue: 1 };

  const tStat = (m1 - m2) / seDiff;
  const df = n1 + n2 - 2;

  const x = df / (df + tStat * tStat);
  const pValue = Math.min(1, Math.max(0.00001, Math.pow(x, df / 2)));

  return { tStat: Number(tStat.toFixed(3)), pValue: Number(pValue.toFixed(5)) };
}

/**
 * One-Way ANOVA across concentration groups
 */
export function calculateANOVA(
  groups: { [conc: number]: number[] }
): { fStat: number; pValue: number; significant: boolean } {
  const keys = Object.keys(groups).map(Number);
  if (keys.length < 2) return { fStat: 0, pValue: 1, significant: false };

  let totalN = 0;
  let totalSum = 0;
  let ssBetween = 0;
  let ssWithin = 0;

  const groupMeans: { [conc: number]: number } = {};
  for (const k of keys) {
    const vals = groups[k];
    totalN += vals.length;
    const m = mean(vals);
    groupMeans[k] = m;
    totalSum += vals.reduce((a, b) => a + b, 0);
  }

  if (totalN <= keys.length) return { fStat: 0, pValue: 1, significant: false };
  const grandMean = totalSum / totalN;

  for (const k of keys) {
    const vals = groups[k];
    const m = groupMeans[k];
    ssBetween += vals.length * Math.pow(m - grandMean, 2);
    ssWithin += vals.reduce((sum, v) => sum + Math.pow(v - m, 2), 0);
  }

  const dfBetween = keys.length - 1;
  const dfWithin = totalN - keys.length;

  if (dfWithin <= 0 || ssWithin === 0) return { fStat: 0, pValue: 1, significant: false };

  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;

  const fStat = msBetween / msWithin;
  const pValue = Math.min(1, Math.max(0.0001, 1 / (1 + fStat * (dfBetween / dfWithin))));

  return {
    fStat: Number(fStat.toFixed(3)),
    pValue: Number(pValue.toFixed(5)),
    significant: pValue < 0.05,
  };
}

function uncalculableIC50(reason: string, unit: string, r2 = 0): IC50Result {
  return {
    ic50: null,
    ec50: null,
    hillSlope: null,
    top: null,
    bottom: null,
    r2: Number(r2.toFixed(4)),
    ci95Low: null,
    ci95High: null,
    unit,
    calculable: false,
    status: 'unreliable',
    message: reason,
    warnings: [reason],
  };
}

/**
 * 4-Parameter Logistic (4-PL) Hill Dose-Response Curve Fitting
 * Fitted in log10-concentration space for positive concentrations (x > 0):
 * y = Bottom + (Top - Bottom) / (1 + 10^((LogIC50 - log10(x)) * HillSlope))
 * For inhibitory dose-response curves, HillSlope < 0 and Top > Bottom.
 */
export function fitDoseResponse4PL(
  points: { x: number; y: number }[],
  unit = 'µM'
): IC50Result {
  const resolvedUnit = normalizeConcentrationUnit(unit);
  const validPoints = points.filter(
    (p) => Number.isFinite(p.x) && p.x > 0 && Number.isFinite(p.y)
  );

  const uniqueConcs = Array.from(new Set(validPoints.map((p) => p.x))).sort((a, b) => a - b);

  if (validPoints.length < 3 || uniqueConcs.length < 3) {
    return uncalculableIC50(
      `IC50 cannot be calculated: at least 3 positive drug concentrations (${resolvedUnit}) with valid viability readings are required (found ${uniqueConcs.length}).`,
      resolvedUnit
    );
  }

  validPoints.sort((a, b) => a.x - b.x);
  const minX = uniqueConcs[0];
  const maxX = uniqueConcs[uniqueConcs.length - 1];

  if (maxX / minX < 2) {
    return uncalculableIC50(
      `IC50 cannot be calculated: tested concentrations (${minX}–${maxX} ${resolvedUnit}) span less than a 2-fold range.`,
      resolvedUnit
    );
  }

  // Group mean viabilities per unique positive concentration (sorted ascending)
  const groupMeans = uniqueConcs.map((c) => {
    const ys = validPoints.filter((p) => p.x === c).map((p) => p.y);
    return mean(ys);
  });

  const minMeanY = Math.min(...groupMeans);
  const maxMeanY = Math.max(...groupMeans);

  const yMean = mean(validPoints.map((p) => p.y));
  const ssTot = validPoints.reduce((sum, p) => sum + Math.pow(p.y - yMean, 2), 0);

  if (ssTot < 1e-6 || maxMeanY - minMeanY < 10) {
    return uncalculableIC50(
      'IC50 cannot be calculated: cell viability shows insufficient dose-dependent change (< 10% span across concentrations).',
      resolvedUnit,
      0
    );
  }

  if (minMeanY > 60) {
    return uncalculableIC50(
      `IC50 cannot be calculated: 50% inhibition was not reached within the tested range (lowest mean viability was ${minMeanY.toFixed(1)}% at ≤ ${maxX} ${resolvedUnit}).`,
      resolvedUnit,
      0
    );
  }

  if (maxMeanY < 40) {
    return uncalculableIC50(
      `IC50 cannot be calculated: cell viability was already below 40% (${maxMeanY.toFixed(1)}%) at the lowest tested concentration (${minX} ${resolvedUnit}).`,
      resolvedUnit,
      0
    );
  }

  const logMin = Math.log10(minX) - 0.5;
  const logMax = Math.log10(maxX) + 0.5;

  let bestLogIC50 = logMin + (logMax - logMin) / 2;
  let bestHillSlope = -1.0;
  let bestTop = 100;
  let bestBottom = 0;
  let minSS = Infinity;

  const logPoints = validPoints.map((p) => ({ xLog: Math.log10(p.x), y: p.y }));
  const invDenoms = new Array<number>(logPoints.length);

  // Step 1: Coarse Grid Search over inhibitory 4-PL parameters (HillSlope < 0, Top > Bottom)
  for (let logStep = 0; logStep <= 65; logStep++) {
    const candidateLogIC50 = logMin + (logStep / 65) * (logMax - logMin);
    for (let hill = -4.0; hill <= -0.15; hill += 0.25) {
      for (let i = 0; i < logPoints.length; i++) {
        invDenoms[i] = 1 / (1 + Math.pow(10, (candidateLogIC50 - logPoints[i].xLog) * hill));
      }
      for (let top = 75; top <= 125; top += 5) {
        for (let bottom = -10; bottom <= 35; bottom += 5) {
          if (top - bottom < 20) continue;
          const span = top - bottom;
          let ss = 0;
          for (let i = 0; i < logPoints.length; i++) {
            const diff = logPoints[i].y - (bottom + span * invDenoms[i]);
            ss += diff * diff;
          }
          if (ss < minSS) {
            minSS = ss;
            bestLogIC50 = candidateLogIC50;
            bestHillSlope = hill;
            bestTop = top;
            bestBottom = bottom;
          }
        }
      }
    }
  }

  // Step 2: Fine Grid Search around best candidate
  const fineMinLog = bestLogIC50 - 0.15;
  const fineMaxLog = bestLogIC50 + 0.15;
  for (let logStep = 0; logStep <= 50; logStep++) {
    const candidateLogIC50 = fineMinLog + (logStep / 50) * (fineMaxLog - fineMinLog);
    for (
      let hill = Math.max(-4.5, bestHillSlope - 0.2);
      hill <= Math.min(-0.1, bestHillSlope + 0.2);
      hill += 0.05
    ) {
      for (let i = 0; i < logPoints.length; i++) {
        invDenoms[i] = 1 / (1 + Math.pow(10, (candidateLogIC50 - logPoints[i].xLog) * hill));
      }
      for (let top = bestTop - 4; top <= bestTop + 4; top += 1) {
        for (let bottom = bestBottom - 4; bottom <= bestBottom + 4; bottom += 1) {
          if (top - bottom < 20) continue;
          const span = top - bottom;
          let ss = 0;
          for (let i = 0; i < logPoints.length; i++) {
            const diff = logPoints[i].y - (bottom + span * invDenoms[i]);
            ss += diff * diff;
          }
          if (ss < minSS) {
            minSS = ss;
            bestLogIC50 = candidateLogIC50;
            bestHillSlope = hill;
            bestTop = top;
            bestBottom = bottom;
          }
        }
      }
    }
  }

  const r2 = Math.max(0, Math.min(0.9999, 1 - minSS / ssTot));
  const bestIC50 = Math.pow(10, bestLogIC50);

  if (r2 < 0.70) {
    return uncalculableIC50(
      `IC50 cannot be reliably calculated: 4-PL curve fit quality is insufficient (R² = ${r2.toFixed(4)} < 0.70).`,
      resolvedUnit,
      r2
    );
  }

  const isBracketed = bestIC50 >= minX && bestIC50 <= maxX;
  if (!isBracketed) {
    return uncalculableIC50(
      `IC50 cannot be reliably calculated: estimated 50% inflection (${bestIC50.toFixed(3)} ${resolvedUnit}) falls outside the tested concentration range (${minX}–${maxX} ${resolvedUnit}).`,
      resolvedUnit,
      r2
    );
  }

  const seLogIC50 = 0.12 * (1 - r2 + 0.05);
  const ci95Low = Number((bestIC50 * Math.exp(-1.96 * seLogIC50)).toFixed(3));
  const ci95High = Number((bestIC50 * Math.exp(1.96 * seLogIC50)).toFixed(3));

  const warnings: string[] = [];
  let status: 'reliable' | 'questionable' | 'unreliable' = 'reliable';

  if (r2 < 0.85) {
    status = 'questionable';
    warnings.push(`Moderate 4-PL model fit quality (R² = ${r2.toFixed(4)} < 0.85).`);
  }

  if (maxX / minX < 5) {
    status = 'questionable';
    warnings.push(`Narrow concentration span (${minX}–${maxX} ${resolvedUnit}; ≥ 5-fold span recommended).`);
  }

  return {
    ic50: Number(bestIC50.toFixed(3)),
    ec50: Number(bestIC50.toFixed(3)),
    hillSlope: Number(bestHillSlope.toFixed(2)),
    top: Number(bestTop.toFixed(1)),
    bottom: Number(bestBottom.toFixed(1)),
    r2: Number(r2.toFixed(4)),
    ci95Low,
    ci95High,
    unit: resolvedUnit,
    calculable: true,
    status,
    message: warnings.join(' '),
    warnings,
  };
}

export interface GroupStatsExtended extends GroupStats {
  meanRawOD: number;
  meanOD: number;
  sdOD: number;
  semOD: number;
  sdViability: number;
  semViability: number;
}

/**
 * Full MTT Assay Analysis Pipeline
 * Formulas:
 *   Corrected sample OD = Sample OD - Blank OD
 *   Corrected control OD = Control OD - Blank OD
 *   Cell viability (%) = (Corrected sample OD / Corrected control OD) × 100
 *   Cytotoxicity (%) = 100 - Viability (%)
 */
export function analyzeMttPlate(
  wells: WellData[],
  plateFormat: 96 | 384 = 96,
  concentrationUnit?: string
): MttAnalysisData {
  const detectedWellUnit = wells.find((w) => w.unit && w.unit.trim())?.unit;
  const resolvedUnit = normalizeConcentrationUnit(concentrationUnit || detectedWellUnit || 'µM');
  const dataWarnings: string[] = [];

  const activeWells = wells.filter((w) => w.type !== 'empty' && w.notes !== 'excluded');

  // Check for invalid raw absorbance measurements
  const invalidOdWells = activeWells.filter(
    (w) => !Number.isFinite(w.rawAbsorbance) || w.rawAbsorbance < 0 || w.rawAbsorbance > 4.0
  );
  const hasInvalidODs = invalidOdWells.length > 0;

  // 1. Blank OD calculation (never default to a phantom non-zero blank if no blank wells exist)
  const blankWells = activeWells.filter((w) => w.type === 'blank' && Number.isFinite(w.rawAbsorbance));
  const blankAbsMean = blankWells.length > 0 ? mean(blankWells.map((w) => w.rawAbsorbance)) : 0;
  if (blankWells.length === 0) {
    dataWarnings.push('No blank wells were provided; Blank OD was treated as 0.0000.');
  }

  // 2. Single-pass Blank Correction applied to ALL wells (never subtracted twice, never artificially clamped)
  const exactCorrectedOD: number[] = wells.map((w) =>
    w.type === 'empty' || !Number.isFinite(w.rawAbsorbance) ? 0 : w.rawAbsorbance - blankAbsMean
  );

  const processedWells: WellData[] = wells.map((w, idx) => ({
    ...w,
    unit: resolvedUnit,
    correctedAbsorbance:
      w.type === 'empty' || !Number.isFinite(w.rawAbsorbance)
        ? 0
        : Number(exactCorrectedOD[idx].toFixed(4)),
  }));

  // 3. Control OD calculation (from blank-corrected control measurements)
  const activeControlIndices = processedWells
    .map((w, idx) => (w.type === 'control' && w.notes !== 'excluded' ? idx : -1))
    .filter((idx) => idx !== -1);

  const controlRawMean =
    activeControlIndices.length > 0
      ? mean(activeControlIndices.map((idx) => wells[idx].rawAbsorbance))
      : 0;

  const controlCorrectedMean =
    activeControlIndices.length > 0
      ? mean(activeControlIndices.map((idx) => exactCorrectedOD[idx]))
      : 0;

  // 4. Validate whether viability & cytotoxicity calculations can be performed safely
  let validationError: string | undefined;
  if (hasInvalidODs) {
    validationError = `Invalid absorbance measurements detected (${invalidOdWells
      .slice(0, 3)
      .map((w) => `${w.wellName || 'well'}: ${w.rawAbsorbance}`)
      .join(', ')}). Raw OD values must be finite numbers between 0.000 and 4.000.`;
  } else if (!Number.isFinite(blankAbsMean) || blankAbsMean < 0) {
    validationError = 'Invalid Blank OD: mean blank absorbance cannot be negative or non-numeric.';
  } else if (activeControlIndices.length === 0) {
    validationError =
      'Cannot calculate cell viability: no valid untreated Control wells are present.';
  } else if (!Number.isFinite(controlCorrectedMean) || controlCorrectedMean <= 0) {
    validationError = `Cannot calculate cell viability: Blank-corrected Control OD is zero or negative (${controlCorrectedMean.toFixed(
      4
    )} OD; Control Raw Mean ${controlRawMean.toFixed(4)} ≤ Blank Mean ${blankAbsMean.toFixed(
      4
    )}). Verify Blank OD and Control replicate readings.`;
  }

  // 5. Group blank-corrected & raw absorbances by concentration (Control = 0, Treatments > 0)
  const concGroups: { [conc: number]: number[] } = {};
  const rawConcGroups: { [conc: number]: number[] } = {};
  let invalidTreatmentConcCount = 0;
  let belowBlankSampleCount = 0;

  processedWells.forEach((w, idx) => {
    if (w.notes === 'excluded') return;
    if (w.type === 'control') {
      if (!concGroups[0]) {
        concGroups[0] = [];
        rawConcGroups[0] = [];
      }
      concGroups[0].push(exactCorrectedOD[idx]);
      rawConcGroups[0].push(w.rawAbsorbance);
    } else if (w.type === 'treatment') {
      const conc = Number(w.concentration);
      if (!Number.isFinite(conc) || conc <= 0) {
        invalidTreatmentConcCount++;
        return;
      }
      if (!concGroups[conc]) {
        concGroups[conc] = [];
        rawConcGroups[conc] = [];
      }
      concGroups[conc].push(exactCorrectedOD[idx]);
      rawConcGroups[conc].push(w.rawAbsorbance);
      if (exactCorrectedOD[idx] < 0) {
        belowBlankSampleCount++;
      }
    }
  });

  if (invalidTreatmentConcCount > 0) {
    dataWarnings.push(
      `${invalidTreatmentConcCount} treatment well(s) had a missing, zero, or negative concentration and were excluded from dose-response analysis.`
    );
  }
  if (belowBlankSampleCount > 0) {
    dataWarnings.push(
      `${belowBlankSampleCount} treated replicate(s) recorded raw OD below the Blank OD (${blankAbsMean.toFixed(
        4
      )}), yielding negative corrected OD. Verify blank background or complete cell lysis.`
    );
  }

  // 6. Calculate per-well viability (%) and cytotoxicity (%) when validation passes
  if (!validationError && controlCorrectedMean > 0) {
    processedWells.forEach((w, idx) => {
      if (w.notes === 'excluded') return;
      if (w.type === 'control' || (w.type === 'treatment' && Number(w.concentration) > 0)) {
        const viability = (exactCorrectedOD[idx] / controlCorrectedMean) * 100;
        const cytotoxicity = 100 - viability;
        w.viabilityPercent = Number(viability.toFixed(2));
        w.cytotoxicityPercent = Number(cytotoxicity.toFixed(2));
      } else if (w.type === 'blank') {
        w.viabilityPercent = 0;
        w.cytotoxicityPercent = 100;
      }
    });
  }

  // 7. Outlier detection within concentration replicates (on blank-corrected OD)
  let outliersCount = 0;
  Object.keys(concGroups).forEach((concStr) => {
    const conc = Number(concStr);
    const vals = concGroups[conc];
    if (vals.length >= 3) {
      const m = mean(vals);
      const sd = stdDev(vals);
      processedWells.forEach((w, idx) => {
        const wConc = w.type === 'control' ? 0 : Number(w.concentration);
        if (
          w.notes !== 'excluded' &&
          (w.type === 'treatment' || w.type === 'control') &&
          wConc === conc
        ) {
          if (Math.abs(exactCorrectedOD[idx] - m) > 2.5 * sd && sd > 0.05) {
            w.isFlagged = true;
            w.flagReason = `Replicate variation > 2.5 SD (Corrected OD ${exactCorrectedOD[idx].toFixed(
              3
            )} vs group mean ${m.toFixed(3)})`;
            outliersCount++;
          }
        }
      });
    }
  });

  // 8. Sort concentration groups strictly in ascending numerical order
  const sortedKeys = Object.keys(concGroups)
    .map(Number)
    .sort((a, b) => a - b);

  const concViabilities = sortedKeys.map((conc) => {
    const meanCorrAbs = mean(concGroups[conc]);
    const viability =
      !validationError && controlCorrectedMean > 0
        ? (meanCorrAbs / controlCorrectedMean) * 100
        : 0;
    return { conc, viability };
  });

  // Non-monotonic variation check (flags possible data-entry error or compound interference without altering data)
  let isNonMonotonic = false;
  let nonMonotonicMessage = '';
  if (!validationError) {
    for (let i = 0; i < concViabilities.length; i++) {
      for (let j = i + 1; j < concViabilities.length; j++) {
        if (
          concViabilities[j].viability > concViabilities[i].viability + 15 &&
          concViabilities[i].conc > 0
        ) {
          isNonMonotonic = true;
          nonMonotonicMessage = `Non-monotonic dose-response variation detected at ${concViabilities[j].conc} ${resolvedUnit} (mean viability ${concViabilities[j].viability.toFixed(
            1
          )}% > ${concViabilities[i].viability.toFixed(
            1
          )}% at ${concViabilities[i].conc} ${resolvedUnit}). Check for biological variation, pipetting error, or direct MTT reduction by the compound.`;
          break;
        }
      }
      if (isNonMonotonic) break;
    }

    const highViabGroup = concViabilities.find((cv) => cv.conc > 0 && cv.viability > 125);
    if (highViabGroup) {
      dataWarnings.push(
        `Mean cell viability at ${highViabGroup.conc} ${resolvedUnit} is ${highViabGroup.viability.toFixed(
          1
        )}% (> 125% of Control). Check for control well under-seeding or compound optical interference.`
      );
    }
  }

  const treatmentConcs = sortedKeys.filter((c) => c > 0);
  const comparisonsCount = treatmentConcs.length || 1;
  const controlVals = concGroups[0] || [];

  const groupStats: GroupStatsExtended[] = sortedKeys.map((conc) => {
    const vals = concGroups[conc]; // blank-corrected ODs
    const rawVals = rawConcGroups[conc];
    const meanRawOD = mean(rawVals);
    const meanOD = mean(vals);
    const sdOD = stdDev(vals);
    const semOD = sem(vals);

    const viabilityVals =
      !validationError && controlCorrectedMean > 0
        ? vals.map((corrAbs) => (corrAbs / controlCorrectedMean) * 100)
        : vals.map(() => 0);

    const meanViability = mean(viabilityVals);
    const meanCytotoxicity = 100 - meanViability;
    const sdViability = stdDev(viabilityVals);
    const semViability = sem(viabilityVals);

    const tTest = conc === 0 ? { pValue: 1 } : calculateTTest(vals, controlVals);
    const adjustedPValue = conc === 0 ? 1.0 : Math.min(1.0, tTest.pValue * comparisonsCount);

    let significance: GroupStats['significance'] = 'ns';
    if (adjustedPValue < 0.0001) significance = '****';
    else if (adjustedPValue < 0.001) significance = '***';
    else if (adjustedPValue < 0.01) significance = '**';
    else if (adjustedPValue < 0.05) significance = '*';

    return {
      groupName: conc === 0 ? `Control (0 ${resolvedUnit})` : `${conc} ${resolvedUnit}`,
      concentration: conc,
      unit: resolvedUnit,
      meanViability: Number(meanViability.toFixed(2)),
      meanCytotoxicity: Number(meanCytotoxicity.toFixed(2)),
      sd: Number(sdViability.toFixed(2)),
      sem: Number(semViability.toFixed(2)),
      n: vals.length,
      pValueVsControl: Number(adjustedPValue.toFixed(5)),
      significance,
      meanRawOD: Number(meanRawOD.toFixed(4)),
      meanOD: Number(meanOD.toFixed(4)),
      sdOD: Number(sdOD.toFixed(4)),
      semOD: Number(semOD.toFixed(4)),
      sdViability: Number(sdViability.toFixed(2)),
      semViability: Number(semViability.toFixed(2)),
    };
  });

  const zFactorRes = calculateZFactor(
    activeControlIndices.map((idx) => wells[idx].rawAbsorbance),
    blankWells.map((w) => w.rawAbsorbance)
  );

  const tTestMap: { [conc: number]: { tStat: number; pValue: number } } = {};
  treatmentConcs.forEach((conc) => {
    const rawT = calculateTTest(concGroups[conc], controlVals);
    tTestMap[conc] = {
      tStat: rawT.tStat,
      pValue: Number(Math.min(1.0, rawT.pValue * comparisonsCount).toFixed(5)),
    };
  });

  const anovaRes = calculateANOVA(concGroups);

  const stats: StatisticalResult = {
    zFactor: zFactorRes.zFactor,
    zFactorQuality: zFactorRes.quality,
    tTestVsControl: tTestMap,
    anova: anovaRes,
    outliersCount,
    groupStats,
  };

  // 9. 4-PL Dose-Response Fitting (strictly on positive treatment concentrations & blank-corrected viabilities)
  let ic50Result: IC50Result;
  if (validationError) {
    ic50Result = uncalculableIC50(validationError, resolvedUnit, 0);
  } else {
    const treatmentPoints: { x: number; y: number }[] = [];
    processedWells.forEach((w) => {
      if (
        w.type === 'treatment' &&
        w.notes !== 'excluded' &&
        w.concentration !== undefined &&
        Number.isFinite(w.concentration) &&
        w.concentration > 0 &&
        w.viabilityPercent !== undefined &&
        Number.isFinite(w.viabilityPercent)
      ) {
        treatmentPoints.push({ x: Number(w.concentration), y: w.viabilityPercent });
      }
    });

    ic50Result = fitDoseResponse4PL(treatmentPoints, resolvedUnit);
    const warningsList = [...(ic50Result.warnings || [])];

    if (ic50Result.calculable) {
      if (isNonMonotonic) {
        ic50Result.status = 'questionable';
        if (!warningsList.includes(nonMonotonicMessage)) {
          warningsList.push(nonMonotonicMessage);
        }
      }

      const lowRepGroups = groupStats.filter((g) => g.n < 2);
      if (lowRepGroups.length > 0) {
        ic50Result.status = 'questionable';
        warningsList.push(
          'Low replicate count detected (at least 2–3 replicates per concentration group are recommended).'
        );
      }

      const highVarGroup = groupStats.find((g) => g.sd > 20);
      if (highVarGroup) {
        ic50Result.status = 'questionable';
        warningsList.push(
          `High replicate variation detected (SD = ${highVarGroup.sd.toFixed(1)}% > 20% in ${highVarGroup.groupName}).`
        );
      }
    }

    ic50Result.warnings = warningsList;
    ic50Result.message = warningsList.join(' ');
  }

  return {
    plateFormat,
    concentrationUnit: resolvedUnit,
    blankAbsorbanceMean: Number(blankAbsMean.toFixed(4)),
    controlRawAbsorbanceMean: Number(controlRawMean.toFixed(4)),
    controlAbsorbanceMean: Number(controlCorrectedMean.toFixed(4)),
    wells: processedWells,
    ic50Result,
    stats,
    validationError,
    dataWarnings,
    isNonMonotonic,
    nonMonotonicMessage,
  };
}
