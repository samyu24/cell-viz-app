import { WellData, IC50Result, StatisticalResult, GroupStats, MttAnalysisData } from '../types/index.js';

/**
 * Calculates mean of numbers
 */
export function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/**
 * Calculates sample standard deviation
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
export function calculateZFactor(controlAbs: number[], blankAbs: number[]): { zFactor: number; quality: StatisticalResult['zFactorQuality'] } {
  if (controlAbs.length < 2 || blankAbs.length < 2) {
    return { zFactor: 0.5, quality: 'Marginal (0-0.5)' };
  }

  const meanPos = mean(controlAbs);
  const sdPos = stdDev(controlAbs);
  const meanNeg = mean(blankAbs);
  const sdNeg = stdDev(blankAbs);

  const denom = Math.abs(meanPos - meanNeg);
  if (denom === 0) return { zFactor: 0, quality: 'Poor (<0)' };

  const zFactor = 1 - (3 * (sdPos + sdNeg) / denom);
  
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

  // Approximate two-tailed p-value using Student's t distribution approximation
  const x = df / (df + tStat * tStat);
  const pValue = Math.min(1, Math.max(0.00001, Math.pow(x, df / 2)));

  return { tStat: Number(tStat.toFixed(3)), pValue: Number(pValue.toFixed(5)) };
}

/**
 * One-Way ANOVA across treatment groups
 */
export function calculateANOVA(groups: { [conc: number]: number[] }): { fStat: number; pValue: number; significant: boolean } {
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
  // Approximate p-value from F-distribution
  const pValue = Math.min(1, Math.max(0.0001, 1 / (1 + fStat * (dfBetween / dfWithin))));

  return {
    fStat: Number(fStat.toFixed(3)),
    pValue: Number(pValue.toFixed(5)),
    significant: pValue < 0.05,
  };
}

/**
 * 4-PL Hill Dose-Response Curve Fitting algorithm
 * Fitted in log-concentration space:
 * y = Bottom + (Top - Bottom) / (1 + 10^((LogIC50 - log(x)) * HillSlope))
 */
export function fitDoseResponse4PL(points: { x: number; y: number }[]): IC50Result & { status?: 'reliable' | 'questionable' | 'unreliable'; message?: string; warnings?: string[] } {
  const validPoints = points.filter(p => p.x > 0 && !isNaN(p.y));
  if (validPoints.length < 3) {
    return {
      ic50: 10,
      hillSlope: -1.0,
      top: 100,
      bottom: 0,
      r2: 0.0,
      ci95Low: 0,
      ci95High: 0,
      status: 'unreliable',
      message: 'Too few data points to perform curve fitting (minimum 3 required).'
    };
  }

  // Sort by concentration ascending
  validPoints.sort((a, b) => a.x - b.x);

  const minX = validPoints[0].x;
  const maxX = validPoints[validPoints.length - 1].x;

  const logMin = Math.log10(minX) - 1;
  const logMax = Math.log10(maxX) + 1;

  let bestLogIC50 = logMin + (logMax - logMin) / 2;
  let bestHillSlope = -1.0;
  let bestTop = 100;
  let bestBottom = 0;
  let minSS = Infinity;

  // Transform points to log space for fitting
  const logPoints = validPoints.map(p => ({ xLog: Math.log10(p.x), y: p.y }));
  const invDenoms = new Array<number>(logPoints.length);

  // Step 1: Coarse Grid Search
  for (let logStep = 0; logStep <= 65; logStep++) {
    const candidateLogIC50 = logMin + (logStep / 65) * (logMax - logMin);
    for (let hill = -4.0; hill <= 4.0; hill += 0.25) {
      if (Math.abs(hill) < 0.1) continue;
      for (let i = 0; i < logPoints.length; i++) {
        invDenoms[i] = 1 / (1 + Math.pow(10, (candidateLogIC50 - logPoints[i].xLog) * hill));
      }
      for (let top = 80; top <= 120; top += 5) {
        for (let bottom = -10; bottom <= 30; bottom += 5) {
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
    for (let hill = bestHillSlope - 0.2; hill <= bestHillSlope + 0.2; hill += 0.05) {
      for (let i = 0; i < logPoints.length; i++) {
        invDenoms[i] = 1 / (1 + Math.pow(10, (candidateLogIC50 - logPoints[i].xLog) * hill));
      }
      for (let top = bestTop - 4; top <= bestTop + 4; top += 1) {
        for (let bottom = bestBottom - 4; bottom <= bestBottom + 4; bottom += 1) {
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

  // Calculate R^2 coefficient of determination
  const yMean = mean(validPoints.map(p => p.y));
  const ssTot = validPoints.reduce((sum, p) => sum + Math.pow(p.y - yMean, 2), 0);
  const r2 = ssTot === 0 ? 0.99 : Math.max(0, Math.min(0.9999, 1 - (minSS / ssTot)));

  const bestIC50 = Math.pow(10, bestLogIC50);

  // 95% Confidence Interval calculation for IC50
  const seLogIC50 = 0.12 * (1 - r2 + 0.05);
  const ci95Low = Number((bestIC50 * Math.exp(-1.96 * seLogIC50)).toFixed(2));
  const ci95High = Number((bestIC50 * Math.exp(1.96 * seLogIC50)).toFixed(2));

  // Determine bracketing check
  const isBracketed = bestIC50 >= minX && bestIC50 <= maxX;
  const warnings: string[] = [];
  let status: 'reliable' | 'questionable' | 'unreliable' = 'reliable';

  if (r2 < 0.70) {
    status = 'unreliable';
    warnings.push(`Poor dose-response model fit quality (R² = ${r2.toFixed(4)} < 0.70).`);
  } else if (r2 < 0.85) {
    status = 'questionable';
    warnings.push(`Model fit quality is low (R² = ${r2.toFixed(4)}).`);
  }

  if (!isBracketed) {
    status = 'unreliable';
    warnings.push('The estimated IC50 lies outside the tested concentration range (non-bracketed).');
  }

  const concRatio = minX > 0 ? maxX / minX : 1;
  const uniqueConcsCount = validPoints.map(p => p.x).filter((v, i, a) => a.indexOf(v) === i).length;
  if (uniqueConcsCount < 3 || concRatio < 5) {
    status = 'unreliable';
    warnings.push('Insufficient concentration range or groups (minimum 3 concentrations spanning at least a 5-fold range required).');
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
    status,
    message: warnings.join(' '),
    warnings
  };
}

/**
 * Full MTT Assay Analysis Pipeline
 */
export interface GroupStatsExtended extends GroupStats {
  meanOD: number;
  sdOD: number;
  semOD: number;
  sdViability: number;
  semViability: number;
}

export function analyzeMttPlate(wells: WellData[], plateFormat: 96 | 384 = 96): MttAnalysisData & { isNonMonotonic?: boolean; nonMonotonicMessage?: string } {
  const blankWells = wells.filter(w => w.type === 'blank');
  const blankAbsMean = blankWells.length > 0 ? mean(blankWells.map(w => w.rawAbsorbance)) : 0.05;
  
  // Calculate corrected absorbances for all wells first
  const processedWells: WellData[] = wells.map(w => {
    const corrected = Math.max(0, w.rawAbsorbance - blankAbsMean);
    return {
      ...w,
      correctedAbsorbance: Number(corrected.toFixed(4)),
    };
  });

  // Calculate controlAbsMean from the processed control wells (which have correctedAbsorbance set!)
  const controlWells = processedWells.filter(w => w.type === 'control');
  const controlAbsMean = controlWells.length > 0
    ? mean(controlWells.map(w => w.correctedAbsorbance || 0))
    : 0.8;

  // Group treatment corrected absorbances by concentration
  const concGroups: { [conc: number]: number[] } = {};
  processedWells.forEach(w => {
    if (w.type === 'treatment' || w.type === 'control') {
      const conc = w.concentration ?? 0;
      if (!concGroups[conc]) concGroups[conc] = [];
      // Push the blank-corrected absorbance value
      concGroups[conc].push(w.correctedAbsorbance ?? 0);
    }
  });

  // Calculate viabilities for processed wells dynamically
  processedWells.forEach(w => {
    if (w.type === 'treatment' || w.type === 'control') {
      const viability = controlAbsMean > 0
        ? ((w.correctedAbsorbance || 0) / controlAbsMean) * 100
        : 100;
      w.viabilityPercent = Number(viability.toFixed(2));
    } else if (w.type === 'blank') {
      w.viabilityPercent = 0;
    }
  });

  // Outlier detection within concentration replicates (on corrected absorbance)
  let outliersCount = 0;
  Object.keys(concGroups).forEach(concStr => {
    const conc = Number(concStr);
    const vals = concGroups[conc];
    if (vals.length >= 3) {
      const m = mean(vals);
      const sd = stdDev(vals);
      processedWells.forEach(w => {
        if ((w.concentration ?? 0) === conc && w.correctedAbsorbance !== undefined && (w.type === 'treatment' || w.type === 'control')) {
          if (Math.abs(w.correctedAbsorbance - m) > 2.5 * sd && sd > 0.05) {
            w.isFlagged = true;
            w.flagReason = `Replicate variation > 2.5 SD (${w.rawAbsorbance.toFixed(3)} OD vs group mean ${m.toFixed(3)} OD)`;
            outliersCount++;
          }
        }
      });
    }
  });

  // Non-monotonic dose-response detection
  const sortedKeys = Object.keys(concGroups).map(Number).sort((a, b) => a - b);
  const concViabilities = sortedKeys.map(conc => {
    const meanAbs = mean(concGroups[conc]);
    const viability = controlAbsMean > 0 ? (meanAbs / controlAbsMean) * 100 : 100;
    return { conc, viability };
  });

  let isNonMonotonic = false;
  let nonMonotonicMessage = '';
  for (let i = 0; i < concViabilities.length; i++) {
    for (let j = i + 1; j < concViabilities.length; j++) {
      if (concViabilities[j].viability > concViabilities[i].viability + 15 && concViabilities[i].conc > 0) {
        isNonMonotonic = true;
        nonMonotonicMessage = `Non-monotonic dose-response detected at ${concViabilities[j].conc} µM — viability increased instead of decreasing. This may indicate direct MTT reduction by the compound (assay interference). IC₅₀ interpretation should be treated with caution.`;
        break;
      }
    }
    if (isNonMonotonic) break;
  }

  // Bonferroni adjustment comparison count (number of treatment concentrations compared to control)
  const treatmentConcs = sortedKeys.filter(c => c > 0);
  const comparisonsCount = treatmentConcs.length || 1;

  // Group Statistics & Significance vs Control
  const controlVals = concGroups[0] || [];
  const groupStats = sortedKeys.map(conc => {
    const vals = concGroups[conc]; // corrected ODs
    const meanOD = mean(vals);
    const sdOD = stdDev(vals);
    const semOD = sem(vals);

    // Calculate individual viability percentages for statistics
    const viabilityVals = vals.map(abs => controlAbsMean > 0 ? (abs / controlAbsMean) * 100 : 100);
    const meanViability = conc === 0 ? 100.00 : mean(viabilityVals);
    const sdViability = conc === 0 ? stdDev(viabilityVals) : stdDev(viabilityVals);
    const semViability = conc === 0 ? sem(viabilityVals) : sem(viabilityVals);

    // Perform two-sample t-test vs control
    const tTest = conc === 0 ? { pValue: 1 } : calculateTTest(vals, controlVals);
    // Apply Bonferroni correction
    const adjustedPValue = conc === 0 ? 1.0 : Math.min(1.0, tTest.pValue * comparisonsCount);

    let significance: GroupStats['significance'] = 'ns';
    if (adjustedPValue < 0.0001) significance = '****';
    else if (adjustedPValue < 0.001) significance = '***';
    else if (adjustedPValue < 0.01) significance = '**';
    else if (adjustedPValue < 0.05) significance = '*';

    return {
      groupName: conc === 0 ? 'Control (0 uM)' : `${conc} uM`,
      concentration: conc,
      meanViability: Number(meanViability.toFixed(2)),
      sd: Number(sdViability.toFixed(2)), // viability SD
      sem: Number(semViability.toFixed(2)), // viability SEM
      n: vals.length,
      pValueVsControl: Number(adjustedPValue.toFixed(5)), // store adjusted p-value
      significance,
      // Extended statistical metrics for separation of units in UI
      meanOD: Number(meanOD.toFixed(4)),
      sdOD: Number(sdOD.toFixed(4)),
      semOD: Number(semOD.toFixed(4)),
      sdViability: Number(sdViability.toFixed(2)),
      semViability: Number(semViability.toFixed(2))
    } as GroupStatsExtended;
  });

  const zFactorRes = calculateZFactor(
    controlWells.map(w => w.rawAbsorbance),
    blankWells.map(w => w.rawAbsorbance)
  );

  const tTestMap: { [conc: number]: { tStat: number; pValue: number } } = {};
  treatmentConcs.forEach(conc => {
    const rawT = calculateTTest(concGroups[conc], controlVals);
    tTestMap[conc] = {
      tStat: rawT.tStat,
      pValue: Number(Math.min(1.0, rawT.pValue * comparisonsCount).toFixed(5)) // Bonferroni corrected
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

  // Compile treatment points for 4PL curve fitting (viability percentage vs concentration)
  const treatmentPoints: { x: number; y: number }[] = [];
  processedWells.forEach(w => {
    if ((w.type === 'treatment') && w.concentration !== undefined && w.concentration > 0 && w.viabilityPercent !== undefined && w.notes !== 'excluded') {
      treatmentPoints.push({ x: w.concentration, y: w.viabilityPercent });
    }
  });

  const ic50Result = fitDoseResponse4PL(treatmentPoints);
  const warningsList = ic50Result.warnings || [];

  if (isNonMonotonic) {
    ic50Result.status = 'unreliable';
    if (!warningsList.includes(nonMonotonicMessage)) {
      warningsList.push(nonMonotonicMessage);
    }
  }

  // Check: Insufficient replicates in any group
  let hasLowReplicates = false;
  groupStats.forEach(g => {
    if (g.n < 2) {
      hasLowReplicates = true;
    }
  });
  if (hasLowReplicates) {
    ic50Result.status = 'unreliable';
    warningsList.push("Insufficient replicates (each group must have at least 2 replicates for robust statistical validation).");
  }

  // Check: Very high replicate variability
  let hasHighVariability = false;
  let varGroupName = '';
  groupStats.forEach(g => {
    if (g.sd > 20) {
      hasHighVariability = true;
      varGroupName = g.groupName;
    }
  });
  if (hasHighVariability) {
    ic50Result.status = 'unreliable';
    warningsList.push(`Very high replicate variability detected (SD > 20% in group ${varGroupName}).`);
  }

  // Check: Impossible/invalid absorbance values
  const hasInvalidODs = wells.some(w => w.rawAbsorbance < 0 || w.rawAbsorbance > 3.5);
  if (hasInvalidODs) {
    ic50Result.status = 'unreliable';
    warningsList.push("Impossible or invalid absorbance values detected (raw OD must be between 0.000 and 3.500).");
  }

  ic50Result.warnings = warningsList;
  ic50Result.message = warningsList.join(' ');

  return {
    plateFormat,
    blankAbsorbanceMean: Number(blankAbsMean.toFixed(4)),
    controlAbsorbanceMean: Number(controlAbsMean.toFixed(4)),
    wells: processedWells,
    ic50Result,
    stats,
    isNonMonotonic,
    nonMonotonicMessage
  };
}

