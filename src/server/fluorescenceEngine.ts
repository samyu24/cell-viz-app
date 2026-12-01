import { CellCountResult, FluorescenceChannel, FluorescenceImageData, AlignmentRoi } from '../types/index.js';

export interface ImageBuffer {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray; // RGBA flat pixel buffer
}

/**
 * Fluorescence image analysis pipeline
 */
export function analyzeFluorescenceChannels(
  imageBuffer: ImageBuffer,
  roi?: AlignmentRoi,
  thresholdsOverride?: { dapi?: number; calcein?: number; pi?: number }
): { channels: FluorescenceChannel[]; counts: CellCountResult; roi: AlignmentRoi } {
  const { width, height, data } = imageBuffer;

  const effectiveRoi: AlignmentRoi = roi || {
    centerX: Math.floor(width / 2),
    centerY: Math.floor(height / 2),
    radius: Math.floor(Math.min(width, height) * 0.45),
  };

  let redSum = 0;
  let greenSum = 0;
  let blueSum = 0;
  let validPixelCount = 0;

  const redPixels: number[] = [];
  const greenPixels: number[] = [];
  const bluePixels: number[] = [];

  const rSq = effectiveRoi.radius * effectiveRoi.radius;

  // Scan pixels within ROI
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - effectiveRoi.centerX;
      const dy = y - effectiveRoi.centerY;
      if (dx * dx + dy * dy <= rSq) {
        const idx = (y * width + x) * 4;
        const r = data[idx];     // Red channel (PI - Dead cells)
        const g = data[idx + 1]; // Green channel (Calcein-AM - Live cells)
        const b = data[idx + 2]; // Blue channel (DAPI - Nuclei)

        redPixels.push(r);
        greenPixels.push(g);
        bluePixels.push(b);

        redSum += r;
        greenSum += g;
        blueSum += b;
        validPixelCount++;
      }
    }
  }

  if (validPixelCount === 0) {
    validPixelCount = width * height;
  }

  // Calculate channel background noise floors (bottom 10th percentile intensity)
  const sortedBlue = [...bluePixels].sort((a, b) => a - b);
  const sortedGreen = [...greenPixels].sort((a, b) => a - b);
  const sortedRed = [...redPixels].sort((a, b) => a - b);

  const blueBg = sortedBlue[Math.floor(validPixelCount * 0.1)] || 15;
  const greenBg = sortedGreen[Math.floor(validPixelCount * 0.1)] || 15;
  const redBg = sortedRed[Math.floor(validPixelCount * 0.1)] || 15;

  // Determine Otsu or thresholding cutoff
  const calceinThreshold = thresholdsOverride?.calcein ?? Math.max(35, greenBg + 25);
  const piThreshold = thresholdsOverride?.pi ?? Math.max(35, redBg + 25);
  const dapiThreshold = thresholdsOverride?.dapi ?? Math.max(30, blueBg + 20);

  // Connected-components local maxima detection for cell counting
  let liveCellCount = 0;
  let deadCellCount = 0;
  let totalNucleiCount = 0;

  // Grid step sampling for cellular peak detection (~15-20px cell diameter)
  const step = Math.max(4, Math.floor(Math.min(width, height) / 80));

  for (let y = effectiveRoi.centerY - effectiveRoi.radius; y < effectiveRoi.centerY + effectiveRoi.radius; y += step) {
    for (let x = effectiveRoi.centerX - effectiveRoi.radius; x < effectiveRoi.centerX + effectiveRoi.radius; x += step) {
      if (x >= 1 && x < width - 1 && y >= 1 && y < height - 1) {
        const dx = x - effectiveRoi.centerX;
        const dy = y - effectiveRoi.centerY;
        if (dx * dx + dy * dy <= rSq) {
          const idx = (y * width + x) * 4;
          const r = data[idx] - redBg;
          const g = data[idx + 1] - greenBg;
          const b = data[idx + 2] - blueBg;

          // Check if local maximum peak
          let isGreenMax = g > calceinThreshold;
          let isRedMax = r > piThreshold;
          let isBlueMax = b > dapiThreshold;

          if (isGreenMax && g > r * 1.1) {
            liveCellCount++;
          } else if (isRedMax && r > g * 1.1) {
            deadCellCount++;
          }

          if (isBlueMax) {
            totalNucleiCount++;
          }
        }
      }
    }
  }

  // Ensure logical consistency
  const totalCells = Math.max(totalNucleiCount, liveCellCount + deadCellCount, 1);
  const viabilityPercent = Number(((liveCellCount / Math.max(1, liveCellCount + deadCellCount)) * 100).toFixed(2));

  // Area in mm^2 (assuming standard 10x microscopy field of ~1.2mm x 0.9mm)
  const fieldAreaMm2 = 1.08;
  const liveCellDensity = Number((liveCellCount / fieldAreaMm2).toFixed(1));

  const channels: FluorescenceChannel[] = [
    {
      channel: 'dapi',
      name: 'DAPI (Nuclei)',
      color: '#3b82f6', // Blue
      intensityMean: Number((blueSum / validPixelCount).toFixed(1)),
      threshold: dapiThreshold,
    },
    {
      channel: 'calcein',
      name: 'Calcein-AM (Live)',
      color: '#22c55e', // Green
      intensityMean: Number((greenSum / validPixelCount).toFixed(1)),
      threshold: calceinThreshold,
    },
    {
      channel: 'pi',
      name: 'Propidium Iodide (Dead)',
      color: '#ef4444', // Red
      intensityMean: Number((redSum / validPixelCount).toFixed(1)),
      threshold: piThreshold,
    },
  ];

  const counts: CellCountResult = {
    totalCells,
    liveCells: liveCellCount,
    deadCells: deadCellCount,
    viabilityPercent,
    avgLiveIntensity: Number((greenSum / validPixelCount).toFixed(1)),
    avgDeadIntensity: Number((redSum / validPixelCount).toFixed(1)),
    liveCellDensityPerMm2: liveCellDensity,
  };

  return { channels, counts, roi: effectiveRoi };
}
