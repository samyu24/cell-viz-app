import React, { useState, useEffect, useRef } from 'react';
import { Experiment, WellData, MttAnalysisData } from '../types/index.js';
import { useAuth } from '../auth/AuthContext';
import { DoseResponseCurve } from './DoseResponseCurve.tsx';
import { ViabilityBarChart } from './ViabilityBarChart.tsx';
import { CytotoxicityBarChart } from './CytotoxicityBarChart.tsx';
import { MeanSdLineChart } from './MeanSdLineChart.tsx';
import { DualLineChart } from './DualLineChart.tsx';
import { MttPdfReport } from './MttPdfReport.tsx';
import { CommentsSection } from '../shared/CommentsSection.tsx';
import * as XLSX from 'xlsx';
import {
  FlaskConical,
  Save,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  FileSpreadsheet,
  Layers,
  ChevronDown,
  ChevronUp,
  Calculator,
  Loader2,
  Trash2,
  Plus,
  Info,
  Settings,
} from 'lucide-react';

interface MttAnalysisViewProps {
  experiment: Experiment;
  initialAnalysis?: any;
  onAnalysisSaved?: () => void;
  onBack?: () => void;
}

function normalizeUnitLabel(u?: string): string {
  if (!u || !u.trim()) return 'µM';
  const t = u.trim();
  if (t.toLowerCase() === 'um' || t === 'uM' || t === 'μM') return 'µM';
  if (t.toLowerCase() === 'ug/ml' || t === 'μg/mL') return 'µg/mL';
  if (t.toLowerCase() === 'nm') return 'nM';
  if (t.toLowerCase() === 'mm') return 'mM';
  if (t.toLowerCase() === 'mg/ml') return 'mg/mL';
  return t;
}

export const MttAnalysisView: React.FC<MttAnalysisViewProps> = ({
  experiment,
  initialAnalysis,
  onAnalysisSaved,
  onBack,
}) => {
  const { token, user } = useAuth();
  const hasInitializedRef = useRef(false);
  const metaStorageKey = `cellviz_exp_info_meta_${experiment.id}`;

  const getSavedMetaUnit = (): string => {
    if (initialAnalysis?.data_json?.concentrationUnit) {
      return normalizeUnitLabel(initialAnalysis.data_json.concentrationUnit);
    }
    if (experiment.concentration_unit) {
      return normalizeUnitLabel(experiment.concentration_unit);
    }
    try {
      const saved = localStorage.getItem(metaStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.concentrationUnit) return normalizeUnitLabel(parsed.concentrationUnit);
      }
    } catch {}
    return 'µM';
  };

  // Stage 1: Setup values
  const [cellLine, setCellLine] = useState<string>(experiment.cell_line || 'MCF-7');
  const [compound, setCompound] = useState<string>(experiment.compound || 'Doxorubicin');
  const [unit, setUnit] = useState<string>(getSavedMetaUnit);
  const [incubationTime, setIncubationTime] = useState<string>(experiment.incubation_time || '48 Hours');
  const [plateFormat, setPlateFormat] = useState<96 | 384>(experiment.plate_format || 96);
  const [replicatesCount, setReplicatesCount] = useState<number>(experiment.num_replicates || 3);
  const [notes, setNotes] = useState<string>('');

  // Stage 2: Data spreadsheet values (rows of concentration + N replicates)
  const [rows, setRows] = useState<{ concentration: string; replicates: string[] }[]>([
    { concentration: 'Control', replicates: ['0.850', '0.842', '0.856'] },
    { concentration: '0.1', replicates: ['0.831', '0.826', '0.835'] },
    { concentration: '1', replicates: ['0.761', '0.754', '0.768'] },
    { concentration: '10', replicates: ['0.521', '0.515', '0.528'] },
    { concentration: '100', replicates: ['0.214', '0.221', '0.209'] },
  ]);
  const [blankValue, setBlankValue] = useState<string>('0.045');

  // Interactive outlier exclusions ("row,col")
  const [excludedWells, setExcludedWells] = useState<Set<string>>(new Set());

  // UI state
  const [showSetup, setShowSetup] = useState<boolean>(true);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [hasAnalyzed, setHasAnalyzed] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<MttAnalysisData | null>(null);
  const [inputValidationError, setInputValidationError] = useState<string | null>(null);
  const [inputWarnings, setInputWarnings] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [showAdvancedCharts, setShowAdvancedCharts] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Update unit label WITHOUT converting numerical concentration values
  const handleUnitSelectChange = (newRawUnit: string) => {
    const normalized = normalizeUnitLabel(newRawUnit);
    setUnit(normalized);

    // Sync unit preference into experiment metadata localStorage
    try {
      const existingRaw = localStorage.getItem(metaStorageKey);
      const existing = existingRaw ? JSON.parse(existingRaw) : {};
      localStorage.setItem(
        metaStorageKey,
        JSON.stringify({ ...existing, concentrationUnit: normalized })
      );
    } catch {}

    // Update displayed analysis result unit labels in-place without converting numbers
    setAnalysisResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        concentrationUnit: normalized,
        wells: prev.wells.map((w) => ({ ...w, unit: normalized })),
        ic50Result: prev.ic50Result
          ? {
              ...prev.ic50Result,
              unit: normalized,
            }
          : prev.ic50Result,
        stats: prev.stats
          ? {
              ...prev.stats,
              groupStats: prev.stats.groupStats.map((g) => ({
                ...g,
                unit: normalized,
                groupName:
                  g.concentration === 0
                    ? `Control (0 ${normalized})`
                    : `${g.concentration} ${normalized}`,
              })),
            }
          : prev.stats,
      };
    });
  };

  // Initialize and populate if saved analysis exists
  useEffect(() => {
    if (hasInitializedRef.current) return;
    if (initialAnalysis?.data_json) {
      const savedUnit =
        initialAnalysis.data_json.concentrationUnit ||
        initialAnalysis.data_json.wells?.find((w: WellData) => w.unit)?.unit;
      if (savedUnit) {
        setUnit(normalizeUnitLabel(savedUnit));
      }
    }

    if (initialAnalysis?.data_json?.wells && initialAnalysis.data_json.wells.length > 0) {
      hasInitializedRef.current = true;
      const dbWells = initialAnalysis.data_json.wells as WellData[];
      const loadedUnit = normalizeUnitLabel(
        initialAnalysis.data_json.concentrationUnit ||
          dbWells.find((w) => w.unit)?.unit ||
          getSavedMetaUnit()
      );
      setUnit(loadedUnit);
      setPlateFormat(initialAnalysis.data_json.plateFormat || 96);
      setNotes(initialAnalysis.data_json.notes || '');

      const blankWells = dbWells.filter((w) => w.type === 'blank');
      const meanBlank =
        blankWells.length > 0
          ? (blankWells.reduce((sum, w) => sum + w.rawAbsorbance, 0) / blankWells.length).toFixed(3)
          : (initialAnalysis.data_json.blankAbsorbanceMean ?? 0.045).toFixed(3);
      setBlankValue(meanBlank);

      const controlWells = dbWells.filter((w) => w.type === 'control');
      controlWells.sort((a, b) => a.row - b.row);
      const ctrlAbs = controlWells.map((w) => w.rawAbsorbance.toString());

      const treatmentWells = dbWells.filter((w) => w.type === 'treatment');
      const groups: { [conc: number]: { row: number; abs: number; type: string }[] } = {};
      treatmentWells.forEach((w) => {
        const conc = w.concentration ?? 0;
        if (conc <= 0) return;
        if (!groups[conc]) groups[conc] = [];
        groups[conc].push({ row: w.row, abs: w.rawAbsorbance, type: w.type });
      });

      const sortedConcs = Object.keys(groups)
        .map(Number)
        .sort((a, b) => a - b);
      let detectedReps = Math.max(controlWells.length, 3);
      sortedConcs.forEach((c) => {
        detectedReps = Math.max(detectedReps, groups[c].length);
      });
      setReplicatesCount(detectedReps);

      const parsedRows: { concentration: string; replicates: string[] }[] = [];
      const formattedCtrl = [...ctrlAbs];
      while (formattedCtrl.length < detectedReps) formattedCtrl.push('');
      parsedRows.push({ concentration: 'Control', replicates: formattedCtrl });

      sortedConcs.forEach((c) => {
        const reps = groups[c];
        reps.sort((a, b) => a.row - b.row);
        const repAbs = reps.map((r) => r.abs.toString());
        while (repAbs.length < detectedReps) repAbs.push('');
        parsedRows.push({ concentration: c.toString(), replicates: repAbs });
      });

      const currentExcluded = new Set<string>();
      dbWells.forEach((w) => {
        if (w.notes === 'excluded') {
          currentExcluded.add(`${w.row},${w.col}`);
        }
      });

      setExcludedWells(currentExcluded);
      setRows(parsedRows);

      setTimeout(() => {
        calculateMetrics(parsedRows, meanBlank, currentExcluded, true, loadedUnit);
      }, 200);
    }
  }, [initialAnalysis]);

  // Adjust table replicates column size when count is edited in setup
  useEffect(() => {
    setRows((prev) =>
      prev.map((row) => {
        const reps = [...row.replicates];
        if (reps.length < replicatesCount) {
          while (reps.length < replicatesCount) reps.push('');
        } else if (reps.length > replicatesCount) {
          reps.length = replicatesCount;
        }
        return { ...row, replicates: reps };
      })
    );
  }, [replicatesCount]);

  // Validate and convert tabular UI state to standard WellData[] format
  // Preserves exact absorbance readings per concentration while sorting treatment groups numerically ascending
  const validateAndConvertToWells = (
    tableRows: { concentration: string; replicates: string[] }[],
    blankVal: string,
    exclusions: Set<string>,
    activeUnit: string
  ): {
    wells: WellData[];
    effectiveFormat: 96 | 384;
    error: string | null;
    warnings: string[];
  } => {
    const warnings: string[] = [];
    const trimmedBlank = blankVal.trim();
    const blankNum = trimmedBlank === '' ? NaN : Number(trimmedBlank);

    if (!Number.isFinite(blankNum) || blankNum < 0 || blankNum > 4.0) {
      return {
        wells: [],
        effectiveFormat: plateFormat,
        error: 'Blank OD must be a valid number between 0.000 and 4.000.',
        warnings,
      };
    }

    const controlRows = tableRows.filter((r) =>
      r.concentration.trim().toLowerCase().startsWith('cont')
    );
    if (controlRows.length === 0) {
      return {
        wells: [],
        effectiveFormat: plateFormat,
        error: 'Control row is missing. An untreated Control (0) group is required for viability calculation.',
        warnings,
      };
    }

    const controlRow = controlRows[0];
    const validCtrlReps = controlRow.replicates
      .slice(0, replicatesCount)
      .filter((v) => v !== undefined && v.trim() !== '');
    if (validCtrlReps.length === 0) {
      return {
        wells: [],
        effectiveFormat: plateFormat,
        error: 'Control row must contain at least one absorbance measurement.',
        warnings,
      };
    }

    for (let i = 0; i < replicatesCount; i++) {
      const rawStr = controlRow.replicates[i]?.trim();
      if (rawStr !== undefined && rawStr !== '') {
        const num = Number(rawStr);
        if (!Number.isFinite(num) || num < 0 || num > 4.0) {
          return {
            wells: [],
            effectiveFormat: plateFormat,
            error: `Control Rep ${i + 1} ("${rawStr}") is invalid. Absorbance OD must be between 0.000 and 4.000.`,
            warnings,
          };
        }
      }
    }

    const rawTreatmentRows = tableRows.filter(
      (r) => !r.concentration.trim().toLowerCase().startsWith('cont')
    );

    const parsedTreatments: { conc: number; replicates: string[]; originalRowNumber: number }[] = [];
    const seenConcs = new Map<number, number>();

    for (let idx = 0; idx < rawTreatmentRows.length; idx++) {
      const row = rawTreatmentRows[idx];
      const concStr = row.concentration.trim();
      const nonEmptyReps = row.replicates
        .slice(0, replicatesCount)
        .filter((v) => v !== undefined && v.trim() !== '');

      // Skip completely blank added rows
      if (concStr === '' && nonEmptyReps.length === 0) {
        continue;
      }

      const concNum = Number(concStr);
      if (concStr === '' || !Number.isFinite(concNum) || concNum <= 0) {
        return {
          wells: [],
          effectiveFormat: plateFormat,
          error: `Treatment concentration "${concStr || '(empty)'}" is invalid. Drug concentrations must be positive numbers (> 0 ${activeUnit}); use the Control row for 0 ${activeUnit}.`,
          warnings,
        };
      }

      if (nonEmptyReps.length === 0) {
        warnings.push(`Concentration ${concNum} ${activeUnit} has no replicate absorbance readings and was skipped.`);
        continue;
      }

      for (let repIdx = 0; repIdx < replicatesCount; repIdx++) {
        const valStr = row.replicates[repIdx]?.trim();
        if (valStr !== undefined && valStr !== '') {
          const od = Number(valStr);
          if (!Number.isFinite(od) || od < 0 || od > 4.0) {
            return {
              wells: [],
              effectiveFormat: plateFormat,
              error: `Concentration ${concNum} ${activeUnit}, Rep ${repIdx + 1} ("${valStr}") is invalid. Absorbance OD must be between 0.000 and 4.000.`,
              warnings,
            };
          }
        }
      }

      if (seenConcs.has(concNum)) {
        warnings.push(
          `Duplicate concentration entry detected (${concNum} ${activeUnit} entered multiple times). Replicates for ${concNum} ${activeUnit} were grouped together; verify whether a different concentration was intended.`
        );
      }
      seenConcs.set(concNum, (seenConcs.get(concNum) || 0) + 1);

      parsedTreatments.push({
        conc: concNum,
        replicates: row.replicates,
        originalRowNumber: idx + 1,
      });
    }

    // Sort treatment groups strictly in ascending numerical order while keeping each row's exact replicates paired with its concentration
    const wasUnsorted = parsedTreatments.some(
      (t, i) => i > 0 && t.conc < parsedTreatments[i - 1].conc
    );
    if (wasUnsorted) {
      warnings.push(
        'Concentrations were entered out of numerical order and have been sorted in ascending order with their paired absorbance readings preserved.'
      );
    }
    parsedTreatments.sort((a, b) => a.conc - b.conc);

    const effectiveFormat: 96 | 384 =
      parsedTreatments.length > 10 || replicatesCount > 8 ? 384 : plateFormat;
    const totalRows = effectiveFormat === 96 ? 8 : 16;
    const totalCols = effectiveFormat === 96 ? 12 : 24;
    const rowLabels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'];

    const wellsList: WellData[] = [];
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < totalCols; c++) {
        const wellName = `${rowLabels[r]}${c + 1}`;
        wellsList.push({
          row: r,
          col: c,
          rowLabel: rowLabels[r],
          colLabel: (c + 1).toString(),
          wellName,
          type: 'empty',
          unit: activeUnit,
          rawAbsorbance: 0,
        });
      }
    }

    // Col 1 (index 0) = Blank reference wells
    const blankRowCount = Math.min(totalRows, Math.max(replicatesCount, 3));
    for (let r = 0; r < blankRowCount; r++) {
      const idx = r * totalCols + 0;
      wellsList[idx].type = 'blank';
      wellsList[idx].rawAbsorbance = blankNum;
    }

    // Col 2 (index 1) = Untreated Control (0 concentration)
    for (let r = 0; r < replicatesCount; r++) {
      if (r >= totalRows) break;
      const val = controlRow.replicates[r]?.trim();
      if (val !== undefined && val !== '') {
        const idx = r * totalCols + 1;
        const isExcluded = exclusions.has(`${r},1`);
        wellsList[idx].type = isExcluded ? 'empty' : 'control';
        wellsList[idx].concentration = 0;
        wellsList[idx].unit = activeUnit;
        wellsList[idx].rawAbsorbance = Number(val);
        if (isExcluded) wellsList[idx].notes = 'excluded';
      }
    }

    // Col 3+ = Ascending Treatment Concentrations
    parsedTreatments.forEach((tRow, colIdx) => {
      const targetCol = colIdx + 2;
      if (targetCol >= totalCols) return;

      for (let r = 0; r < replicatesCount; r++) {
        if (r >= totalRows) break;
        const val = tRow.replicates[r]?.trim();
        if (val !== undefined && val !== '') {
          const idx = r * totalCols + targetCol;
          const isExcluded = exclusions.has(`${r},${targetCol}`);
          wellsList[idx].type = isExcluded ? 'empty' : 'treatment';
          wellsList[idx].concentration = tRow.conc;
          wellsList[idx].unit = activeUnit;
          wellsList[idx].rawAbsorbance = Number(val);
          if (isExcluded) wellsList[idx].notes = 'excluded';
        }
      }
    });

    return {
      wells: wellsList,
      effectiveFormat,
      error: null,
      warnings,
    };
  };

  const calculateMetrics = async (
    currentRows = rows,
    currentBlank = blankValue,
    currentExclusions = excludedWells,
    isInitial = false,
    overrideUnit?: string
  ) => {
    const activeUnit = normalizeUnitLabel(overrideUnit || unit);
    setInputValidationError(null);

    const conversion = validateAndConvertToWells(
      currentRows,
      currentBlank,
      currentExclusions,
      activeUnit
    );
    setInputWarnings(conversion.warnings);

    if (conversion.error) {
      setInputValidationError(conversion.error);
      return;
    }

    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/mtt/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          wells: conversion.wells,
          plateFormat: conversion.effectiveFormat,
          concentrationUnit: activeUnit,
        }),
      });
      const data = await res.json();
      if (res.ok && data.result) {
        setAnalysisResult(data.result);
        setHasAnalyzed(true);

        // Keep table rows visibly sorted in ascending numerical order after manual run (preserving exact replicates)
        if (!isInitial) {
          const ctrlRows = currentRows.filter((r) =>
            r.concentration.trim().toLowerCase().startsWith('cont')
          );
          const trtRows = currentRows
            .filter((r) => !r.concentration.trim().toLowerCase().startsWith('cont'))
            .sort((a, b) => {
              const na = parseFloat(a.concentration);
              const nb = parseFloat(b.concentration);
              if (!Number.isFinite(na)) return 1;
              if (!Number.isFinite(nb)) return -1;
              return na - nb;
            });
          setRows([...ctrlRows, ...trtRows]);

          if (!data.result.validationError) {
            try {
              await fetch('/api/mtt/save', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  experiment_id: experiment.id,
                  data: {
                    plateFormat: conversion.effectiveFormat,
                    concentrationUnit: activeUnit,
                    wells: conversion.wells,
                    notes,
                  },
                }),
              });
              if (onAnalysisSaved) onAnalysisSaved();
            } catch (saveErr) {
              console.error('Failed to auto-save analysis:', saveErr);
            }
          }
        }

        setTimeout(() => {
          document.getElementById('mtt-results-section')?.scrollIntoView({ behavior: 'smooth' });
        }, 150);
      } else {
        setInputValidationError(data.error || 'Failed to analyze absorbance values.');
      }
    } catch (e: any) {
      setInputValidationError('Error calculating metrics: ' + e.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSave = async () => {
    if (!analysisResult || analysisResult.validationError) return;
    setIsSaving(true);
    setSaveMessage(null);
    try {
      const conversion = validateAndConvertToWells(rows, blankValue, excludedWells, unit);
      if (conversion.error) {
        setSaveMessage(`Save blocked: ${conversion.error}`);
        setIsSaving(false);
        return;
      }

      const res = await fetch('/api/mtt/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          experiment_id: experiment.id,
          data: {
            plateFormat: conversion.effectiveFormat,
            concentrationUnit: unit,
            wells: conversion.wells,
            notes,
          },
        }),
      });

      if (res.ok) {
        setSaveMessage('MTT Analysis saved successfully!');
        if (onAnalysisSaved) onAnalysisSaved();
      } else {
        const err = await res.json();
        setSaveMessage(`Save failed: ${err.error}`);
      }
    } catch (err: any) {
      setSaveMessage(`Save error: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCellChange = (rowIndex: number, repIndex: number, val: string) => {
    const updated = rows.map((r, idx) =>
      idx === rowIndex
        ? { ...r, replicates: r.replicates.map((rv, rIdx) => (rIdx === repIndex ? val : rv)) }
        : r
    );
    setRows(updated);
  };

  const handleConcentrationChange = (rowIndex: number, val: string) => {
    const updated = rows.map((r, idx) => (idx === rowIndex ? { ...r, concentration: val } : r));
    setRows(updated);
  };

  const addRow = () => {
    const emptyReps = Array(replicatesCount).fill('');
    setRows([...rows, { concentration: '', replicates: emptyReps }]);
  };

  const deleteRow = (index: number) => {
    if (rows[index].concentration.toLowerCase() === 'control') {
      setInputValidationError('Cannot delete the untreated Control row.');
      return;
    }
    setRows(rows.filter((_, i) => i !== index));
  };

  const toggleWellExclusion = (row: number, col: number) => {
    const key = `${row},${col}`;
    const updated = new Set(excludedWells);
    if (updated.has(key)) {
      updated.delete(key);
    } else {
      updated.add(key);
    }
    setExcludedWells(updated);
    calculateMetrics(rows, blankValue, updated);
  };

  // Drag and Drop File Handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleFileImport = (file: File) => {
    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
    const reader = new FileReader();

    if (isExcel) {
      reader.onload = (e) => {
        try {
          const ab = e.target?.result as ArrayBuffer;
          const workbook = XLSX.read(ab, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const csvText = XLSX.utils.sheet_to_csv(worksheet);
          handleCSVUpload(csvText);
        } catch (err: any) {
          setInputValidationError('Failed to parse Excel file: ' + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      reader.onload = (e) => {
        if (e.target?.result) {
          handleCSVUpload(e.target.result as string);
        }
      };
      reader.readAsText(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileImport(e.dataTransfer.files[0]);
    }
  };

  const handleCSVUpload = (text: string) => {
    try {
      setInputValidationError(null);
      const cleanText = text.replace(/^\uFEFF/, '');
      const lines = cleanText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      if (lines.length === 0) throw new Error('File is empty');

      let headerRowIndex = -1;
      let header: string[] = [];

      for (let i = 0; i < lines.length; i++) {
        const parts = lines[i].split(/[,\t;]/).map((p) => p.trim());
        if (parts.length > 0) {
          const firstCol = parts[0].replace(/['"]/g, '');
          if (firstCol.toLowerCase().startsWith('conc') || firstCol.toLowerCase().startsWith('dose')) {
            headerRowIndex = i;
            header = parts;
            // Detect unit in header parentheses e.g. "Concentration (nM)" without altering numbers
            const unitMatch = firstCol.match(/\(([^)]+)\)/);
            if (unitMatch && unitMatch[1]) {
              const extractedUnit = normalizeUnitLabel(unitMatch[1]);
              if (['µM', 'nM', 'mM', 'µg/mL', 'mg/mL'].includes(extractedUnit)) {
                handleUnitSelectChange(extractedUnit);
              }
            }
            break;
          }
        }
      }

      if (headerRowIndex === -1) {
        headerRowIndex = 0;
        header = lines[0].split(/[,\t;]/).map((h) => h.trim());
      }

      let concIdx = -1;
      const repIndices: number[] = [];

      header.forEach((colName, idx) => {
        const lower = colName.replace(/['"]/g, '').toLowerCase();
        if (concIdx === -1 && (lower.startsWith('conc') || lower.startsWith('dose'))) {
          concIdx = idx;
        } else if (lower.includes('rep')) {
          repIndices.push(idx);
        }
      });

      if (concIdx === -1) concIdx = 0;
      if (repIndices.length === 0) {
        for (let idx = 1; idx < Math.min(header.length, 9); idx++) {
          repIndices.push(idx);
        }
      }

      if (repIndices.length < 2) {
        throw new Error('Could not find Concentration and at least 2 Replicate columns in file header.');
      }

      const newRows: { concentration: string; replicates: string[] }[] = [];
      let hasControl = false;

      for (let i = headerRowIndex + 1; i < lines.length; i++) {
        const parts = lines[i].split(/[,\t;]/).map((p) => p.replace(/['"]/g, '').trim());
        if (parts.length <= concIdx) continue;

        const rawConc = parts[concIdx] || '';
        if (rawConc.toLowerCase() === 'blank' || rawConc.toLowerCase() === 'blk') {
          const blankVals = repIndices
            .map((ri) => parseFloat(parts[ri]))
            .filter((v) => Number.isFinite(v) && v >= 0 && v <= 4.0);
          if (blankVals.length > 0) {
            const avgBlank = blankVals.reduce((a, b) => a + b, 0) / blankVals.length;
            setBlankValue(avgBlank.toFixed(3));
          }
          continue;
        }

        const parsedConc = parseFloat(rawConc);
        const isControlRow =
          !hasControl &&
          (rawConc.toLowerCase() === 'control' ||
            rawConc.toLowerCase() === 'ctrl' ||
            parsedConc === 0);

        const isValidPositiveNumber = Number.isFinite(parsedConc) && parsedConc > 0;
        if (!isControlRow && (!rawConc || !isValidPositiveNumber)) {
          break;
        }

        let concVal = rawConc;
        if (isControlRow) {
          concVal = 'Control';
          hasControl = true;
        } else {
          concVal = Number(parsedConc).toString();
        }

        const repStrs: string[] = [];
        for (let rPos = 0; rPos < repIndices.length; rPos++) {
          const rawCell = parts[repIndices[rPos]];
          if (rawCell === undefined || rawCell === '') {
            repStrs.push('');
            continue;
          }
          const repVal = parseFloat(rawCell);
          if (!Number.isFinite(repVal) || repVal < 0 || repVal > 4.0) {
            throw new Error(
              `Row ${i + 1} (Concentration: ${rawConc}) has an invalid Rep ${rPos + 1} OD value: "${rawCell}". Every OD value must be between 0.000 and 4.000.`
            );
          }
          repStrs.push(repVal.toFixed(3));
        }

        newRows.push({
          concentration: concVal,
          replicates: repStrs,
        });
      }

      if (newRows.length === 0) throw new Error('No valid data rows found in spreadsheet.');

      // Sort imported treatment rows ascending numerically while keeping Control first
      const ctrlImported = newRows.filter((r) => r.concentration === 'Control');
      const trtImported = newRows
        .filter((r) => r.concentration !== 'Control')
        .sort((a, b) => parseFloat(a.concentration) - parseFloat(b.concentration));

      setReplicatesCount(Math.min(8, Math.max(2, repIndices.length)));
      setRows([...ctrlImported, ...trtImported]);
    } catch (e: any) {
      setInputValidationError('Failed to parse file: ' + e.message);
    }
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileImport(e.target.files[0]);
    }
  };

  const activeUnit = normalizeUnitLabel(analysisResult?.concentrationUnit || unit);
  const flaggedWells =
    analysisResult?.wells?.filter((w) => w.isFlagged && w.viabilityPercent !== undefined) || [];
  const combinedWarnings = [
    ...inputWarnings,
    ...(analysisResult?.dataWarnings || []),
  ];
  const isIc50Calculable =
    !analysisResult?.validationError &&
    analysisResult?.ic50Result?.calculable !== false &&
    analysisResult?.ic50Result?.ic50 !== null &&
    analysisResult?.ic50Result?.ic50 !== undefined;

  return (
    <div id="mtt-workspace-root" className="space-y-6 max-w-7xl mx-auto">
      {/* 1. Header Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-mono uppercase tracking-wider font-bold">
              MTT Colorimetric Assay
            </span>
            <span className="text-xs text-slate-400 font-mono">• Concentration Unit: {unit}</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">{experiment.title}</h1>
        </div>

        <div className="flex items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              className="px-3.5 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
            >
              Back
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={isSaving || !hasAnalyzed || Boolean(analysisResult?.validationError)}
            className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving...' : 'Save Workspace'}
          </button>
        </div>
      </div>

      {saveMessage && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            saveMessage.includes('successfully')
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> {saveMessage}
        </div>
      )}

      {inputValidationError && (
        <div
          id="mtt-input-validation-error"
          className="p-4 bg-red-50 border border-red-200 text-red-900 rounded-2xl flex items-start gap-3 text-xs leading-relaxed shadow-sm"
        >
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block mb-0.5">Data Validation Error</span>
            <p>{inputValidationError}</p>
          </div>
        </div>
      )}

      {/* 2. Setup Section */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <button
          onClick={() => setShowSetup(!showSetup)}
          className="w-full p-4 flex items-center justify-between bg-slate-50 hover:bg-slate-100/70 transition border-b border-slate-150"
        >
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 font-mono">
            <Settings className="w-4 h-4 text-emerald-700" /> Stage 1: Assay Setup &amp; Parameters
          </h3>
          {showSetup ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {showSetup && (
          <div className="p-5 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 text-xs">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Cell Line
              </label>
              <input
                type="text"
                value={cellLine}
                onChange={(e) => setCellLine(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Compound/Drug
              </label>
              <input
                type="text"
                value={compound}
                onChange={(e) => setCompound(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Unit
              </label>
              <select
                id="mtt-unit-select"
                value={unit}
                onChange={(e) => handleUnitSelectChange(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              >
                <option value="µM">µM</option>
                <option value="nM">nM</option>
                <option value="mM">mM</option>
                <option value="µg/mL">µg/mL</option>
                <option value="mg/mL">mg/mL</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Incubation
              </label>
              <input
                type="text"
                value={incubationTime}
                onChange={(e) => setIncubationTime(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Plate Format
              </label>
              <select
                value={plateFormat}
                onChange={(e) => setPlateFormat(Number(e.target.value) as 96 | 384)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              >
                <option value={96}>96-Well</option>
                <option value={384}>384-Well</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Replicates (N)
              </label>
              <input
                type="number"
                min="2"
                max="8"
                value={replicatesCount}
                onChange={(e) =>
                  setReplicatesCount(Math.max(2, Math.min(8, parseInt(e.target.value) || 3)))
                }
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Blank OD
              </label>
              <input
                id="mtt-blank-od-input"
                type="number"
                step="0.001"
                min="0"
                max="4"
                value={blankValue}
                onChange={(e) => setBlankValue(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold font-mono"
                placeholder="0.045"
              />
            </div>
          </div>
        )}
      </div>

      {/* 3. Data Entry Spreadsheet & CSV Import */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Spreadsheet Table (Left Column) */}
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 font-mono">
              <Calculator className="w-4 h-4 text-emerald-700" /> Stage 2: Enter Replicate Absorbance Values
            </h3>
            <button
              onClick={addRow}
              className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-100 hover:bg-emerald-100 text-[10px] font-bold rounded-lg transition flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Concentration
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-500 font-mono text-[9px] uppercase tracking-wider border-b border-slate-100">
                  <th id="mtt-concentration-col-header" className="py-2 pr-4 min-w-[140px]">
                    Concentration <span className="normal-case font-bold text-slate-700">({unit})</span>
                  </th>
                  {Array.from({ length: replicatesCount }).map((_, idx) => (
                    <th key={idx} className="py-2 px-2">
                      Rep {idx + 1}
                    </th>
                  ))}
                  <th className="py-2 text-center w-12">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/50">
                    <td className="py-2 pr-4">
                      {row.concentration.toLowerCase() === 'control' ? (
                        <span className="px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-bold block text-center">
                          Control (0 {unit})
                        </span>
                      ) : (
                        <div className="relative">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={row.concentration}
                            onChange={(e) => handleConcentrationChange(rIdx, e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-semibold font-mono text-slate-800"
                            placeholder={`Dose (${unit})`}
                          />
                        </div>
                      )}
                    </td>
                    {Array.from({ length: replicatesCount }).map((_, repIdx) => (
                      <td key={repIdx} className="py-2 px-1">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          max="4"
                          value={row.replicates[repIdx] || ''}
                          onChange={(e) => handleCellChange(rIdx, repIdx, e.target.value)}
                          className="w-16 sm:w-20 px-2 py-1.5 border border-slate-200 rounded-lg font-mono text-center text-slate-800 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none"
                          placeholder="0.000"
                        />
                      </td>
                    ))}
                    <td className="py-2 text-center">
                      {row.concentration.toLowerCase() !== 'control' && (
                        <button
                          onClick={() => deleteRow(rIdx)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                          title="Remove concentration"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Import CSV Card (Right Column) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 font-mono">
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Excel/CSV Spreadsheet Import
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Upload your plate-reader spreadsheet with concentrations ({unit}) in the first column and replicate OD readings in subsequent columns.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/comma-separated-values"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <div
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
              onClick={triggerFileSelect}
              className={`p-6 border-2 border-dashed rounded-xl text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 ${
                dragActive
                  ? 'border-emerald-700 bg-emerald-50/50'
                  : 'border-slate-300 hover:border-emerald-600 hover:bg-slate-50/50'
              }`}
            >
              <FileSpreadsheet className="w-8 h-8 text-slate-400" />
              <div className="text-[11px] font-semibold text-slate-700">
                Drag &amp; Drop Excel/CSV File or Click to Browse
              </div>
              <div className="text-[9px] text-slate-400 uppercase font-mono">
                Supports Excel (.xlsx, .xls) or delimited CSV
              </div>
            </div>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-[10px] text-slate-500 font-mono space-y-1">
            <div className="font-bold text-slate-700 flex items-center gap-1.5 mb-1 text-[11px]">
              <Info className="w-3.5 h-3.5 text-emerald-700" /> Example CSV layout:
            </div>
            <div>Concentration ({unit}), Rep 1, Rep 2, Rep 3</div>
            <div>Control, 0.850, 0.842, 0.856</div>
            <div>0.1, 0.831, 0.826, 0.835</div>
            <div>1.0, 0.761, 0.754, 0.768</div>
          </div>
        </div>
      </div>

      {/* 4. Action Button */}
      <div className="pt-2">
        <button
          id="mtt-analyse-btn"
          type="button"
          disabled={isAnalyzing}
          onClick={() => calculateMetrics()}
          className="w-full py-4 bg-[#0d1f13] hover:bg-[#1a3321] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-2xl text-base font-bold transition shadow-md border border-[#2d5a3c] flex items-center justify-center gap-3 cursor-pointer"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-6 h-6 text-[#4ade80] animate-spin" />
              <span>RUNNING BIOMETRIC ANALYSIS &amp; SIGMOID FIT...</span>
            </>
          ) : (
            <>
              <FlaskConical className="w-6 h-6 text-[#4ade80]" />
              <span>RUN ANALYSIS &amp; FIT CURVE</span>
            </>
          )}
        </button>
      </div>

      {/* 5. Results Section */}
      {hasAnalyzed && analysisResult && (
        <div id="mtt-results-section" className="space-y-6 pt-6 border-t border-slate-200">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#1a3321] flex items-center gap-2">
                <BarChart3 className="w-6 h-6 text-[#2d5a3c]" /> Stage 4: Results &amp; Curve-Fitting Analytics
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Blank-corrected optical density (Mean Blank = {analysisResult.blankAbsorbanceMean.toFixed(4)} OD, Corrected Control = {analysisResult.controlAbsorbanceMean.toFixed(4)} OD), cell viability, cytotoxicity, and 4-PL potency ({activeUnit}).
              </p>
            </div>
          </div>

          {/* Blocking Blank / Control Validation Error */}
          {analysisResult.validationError ? (
            <div
              id="mtt-calculation-validation-error"
              className="p-5 bg-red-50 border border-red-200 text-red-900 rounded-2xl flex items-start gap-3 text-xs leading-relaxed shadow-sm"
            >
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-sm block mb-1">
                  Calculation Error — Blank / Control OD Validation Failed
                </span>
                <p>{analysisResult.validationError}</p>
              </div>
            </div>
          ) : (
            <>
              {/* Data-Entry & Experimental Variation Warnings */}
              {combinedWarnings.length > 0 && (
                <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl flex items-start gap-3 text-xs leading-relaxed shadow-sm">
                  <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-bold block">Experimental Data &amp; Ordering Notices</span>
                    <ul className="list-disc list-inside space-y-0.5">
                      {combinedWarnings.map((wMsg, idx) => (
                        <li key={idx}>{wMsg}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* Non-Monotonic Dose-Response Variation Notice */}
              {analysisResult.isNonMonotonic && (
                <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl flex items-start gap-3 text-xs leading-relaxed shadow-sm">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block mb-1">
                      Dose-Response Variation / Possible Data-Entry Anomaly Flagged
                    </span>
                    <p>
                      {analysisResult.nonMonotonicMessage ||
                        'Non-monotonic dose-response variation detected. Raw measurements were not altered; review experimental data carefully.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Uncalculable IC50 Alert */}
              {!isIc50Calculable && (
                <div
                  id="mtt-ic50-uncalculable-alert"
                  className="p-4 bg-red-50 border border-red-200 text-red-900 rounded-2xl flex items-start gap-3 text-xs leading-relaxed shadow-sm"
                >
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block mb-1">IC₅₀ Cannot Be Reliably Calculated</span>
                    <p>
                      {analysisResult.ic50Result?.message ||
                        'The available concentration-viability data does not support a reliable 4-parameter logistic IC50 estimate.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Questionable Fit Quality Caution */}
              {isIc50Calculable &&
                analysisResult.ic50Result?.status === 'questionable' &&
                !analysisResult.isNonMonotonic && (
                  <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl flex items-start gap-3 text-xs leading-relaxed shadow-sm">
                    <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block mb-1">Model Fit Quality Caution</span>
                      <p>
                        {analysisResult.ic50Result.message ||
                          '4-PL model fit converged with moderate variation. Review replicate statistics when interpreting IC50.'}
                      </p>
                    </div>
                  </div>
                )}

              {/* KPI Dashboard */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-slate-500 text-[10px] block uppercase font-bold tracking-wider mb-1">
                    Calculated Potency (IC₅₀)
                  </span>
                  {isIc50Calculable ? (
                    <span
                      id="mtt-kpi-ic50"
                      className={`${
                        analysisResult.ic50Result?.status === 'questionable'
                          ? 'text-amber-700'
                          : 'text-emerald-800'
                      } font-bold text-2xl`}
                    >
                      {analysisResult.ic50Result?.ic50} {activeUnit}
                    </span>
                  ) : (
                    <span id="mtt-kpi-ic50" className="text-red-700 font-bold text-sm block mt-1">
                      Cannot be calculated
                    </span>
                  )}
                  <span className="text-[10px] text-slate-400 block mt-1">
                    4-PL half-maximal inhibitory concentration
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-slate-500 text-[10px] block uppercase font-bold tracking-wider mb-1">
                    95% Confidence Bounds
                  </span>
                  <span className="text-slate-800 font-bold text-base">
                    {isIc50Calculable &&
                    analysisResult.ic50Result?.ci95Low !== null &&
                    analysisResult.ic50Result?.ci95High !== null
                      ? `${analysisResult.ic50Result?.ci95Low} – ${analysisResult.ic50Result?.ci95High} ${activeUnit}`
                      : 'N/A'}
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-2">
                    IC₅₀ statistical interval ({activeUnit})
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-slate-500 text-[10px] block uppercase font-bold tracking-wider mb-1">
                    Fit Quality (R²)
                  </span>
                  <span className="text-slate-800 font-bold text-2xl">
                    {isIc50Calculable ? analysisResult.ic50Result?.r2.toFixed(4) : 'N/A'}
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-1">
                    4-PL goodness of fit
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-slate-500 text-[10px] block uppercase font-bold tracking-wider mb-1">
                    Assay Quality (Z′-Score)
                  </span>
                  <span
                    className={`font-bold text-lg ${
                      analysisResult.stats?.zFactor !== undefined && analysisResult.stats.zFactor >= 0.5
                        ? 'text-emerald-700'
                        : 'text-amber-600'
                    }`}
                  >
                    {analysisResult.stats?.zFactor ?? '0.00'}
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-2">
                    {analysisResult.stats?.zFactorQuality || 'Marginal'} (&gt;0.5 = excellent)
                  </span>
                </div>
              </div>

              {/* Primary Curves & Graphs */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div id="chart-mtt-dose-response">
                  <DoseResponseCurve
                    title="Cell Viability Dose-Response Curve (4-PL Hill Fit)"
                    ic50Result={analysisResult.ic50Result}
                    groupStats={analysisResult.stats?.groupStats}
                    unit={activeUnit}
                  />
                </div>

                <div className="space-y-6">
                  <ViabilityBarChart
                    groupStats={analysisResult.stats?.groupStats || []}
                    unit={activeUnit}
                  />
                  <CytotoxicityBarChart
                    groupStats={analysisResult.stats?.groupStats || []}
                    unit={activeUnit}
                  />
                </div>
              </div>

              {/* Collapsed Advanced Charts Section for PDF exports compatibility */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <button
                  onClick={() => setShowAdvancedCharts(!showAdvancedCharts)}
                  className="w-full p-3.5 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 font-mono"
                >
                  <span>Advanced Charts (Click to expand)</span>
                  {showAdvancedCharts ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                <div
                  className={`p-5 space-y-6 ${
                    showAdvancedCharts
                      ? 'block'
                      : 'block absolute left-[-9999px] top-[-9999px] w-[800px] opacity-0 pointer-events-none'
                  }`}
                >
                  <div id="chart-mtt-mean-sd-wrapper">
                    <MeanSdLineChart
                      groupStats={analysisResult.stats?.groupStats || []}
                      unit={activeUnit}
                    />
                  </div>
                  <div id="chart-mtt-dual-line-wrapper">
                    <DualLineChart
                      groupStats={analysisResult.stats?.groupStats || []}
                      ic50Value={isIc50Calculable ? analysisResult.ic50Result?.ic50 : null}
                      unit={activeUnit}
                    />
                  </div>
                </div>
              </div>

              {/* Compact Results Table */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 font-mono">
                  <Layers className="w-4 h-4 text-emerald-700" /> Blank-Corrected Summary Statistics Table
                </h3>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="text-slate-500 uppercase tracking-wider text-[9px] border-b border-slate-100">
                        <th className="py-2 pr-2">
                          Concentration <span className="normal-case font-bold">({activeUnit})</span>
                        </th>
                        <th className="py-2 px-2 text-center">n</th>
                        <th className="py-2 px-2">Raw Mean OD</th>
                        <th className="py-2 px-2">Corrected Mean OD</th>
                        <th className="py-2 px-2">SD (OD)</th>
                        <th className="py-2 px-2">Mean Viability (%)</th>
                        <th className="py-2 px-2">SD (%)</th>
                        <th className="py-2 px-2">SEM (%)</th>
                        <th className="py-2 px-2">Cytotoxicity (%)</th>
                        <th className="py-2 text-right">Significance (adj. p)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                      {analysisResult.stats?.groupStats?.map((g, idx) => {
                        const cytotoxicity =
                          g.meanCytotoxicity !== undefined
                            ? g.meanCytotoxicity.toFixed(2)
                            : (100 - g.meanViability).toFixed(2);
                        const groupLabel =
                          g.concentration === 0
                            ? `Control (0 ${activeUnit})`
                            : `${g.concentration} ${activeUnit}`;
                        return (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="py-2.5 font-bold text-slate-900 font-sans">{groupLabel}</td>
                            <td className="py-2.5 px-2 text-center font-sans">{g.n}</td>
                            <td className="py-2.5 px-2 text-slate-500">
                              {g.meanRawOD !== undefined ? g.meanRawOD.toFixed(4) : '—'}
                            </td>
                            <td className="py-2.5 px-2 font-semibold">
                              {g.meanOD !== undefined ? g.meanOD.toFixed(4) : '0.0000'}
                            </td>
                            <td className="py-2.5 px-2 text-slate-500">
                              ±{g.sdOD !== undefined ? g.sdOD.toFixed(4) : '0.0000'}
                            </td>
                            <td className="py-2.5 px-2 text-emerald-800 font-bold">
                              {g.meanViability.toFixed(2)}%
                            </td>
                            <td className="py-2.5 px-2 text-slate-500">
                              ±{(g.sdViability ?? g.sd).toFixed(2)}%
                            </td>
                            <td className="py-2.5 px-2 text-slate-500">
                              ±{(g.semViability ?? g.sem).toFixed(2)}%
                            </td>
                            <td className="py-2.5 px-2 text-red-700 font-bold">{cytotoxicity}%</td>
                            <td className="py-2.5 text-right font-sans">
                              <span
                                className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                                  g.significance === 'ns'
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                p = {g.pValueVsControl} ({g.significance})
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-150 text-[10px] text-slate-500 font-mono leading-relaxed">
                  <span className="font-bold text-slate-700 block mb-0.5">
                    Formulas Applied (Single-Pass Blank Correction):
                  </span>
                  <p>
                    • Corrected Sample OD = Sample OD − Blank OD | Corrected Control OD = Control OD − Blank OD (Mean Blank = {analysisResult.blankAbsorbanceMean.toFixed(4)} OD; Corrected Control Mean = {analysisResult.controlAbsorbanceMean.toFixed(4)} OD).
                  </p>
                  <p>
                    • Cell Viability (%) = (Corrected Sample OD / Corrected Control OD) × 100.
                  </p>
                  <p>• Cytotoxicity (%) = 100 − Viability (%).</p>
                  <p>
                    • Statistical Comparisons: Unpaired two-sample t-test vs. Control with Bonferroni correction (M ={' '}
                    {Math.max(
                      1,
                      (analysisResult.stats?.groupStats?.filter((g) => g.concentration > 0).length || 1)
                    )}{' '}
                    treatment groups).
                  </p>
                </div>
              </div>

              {/* Outlier Exclusion Manager */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 font-mono">
                  <AlertTriangle className="w-4 h-4 text-amber-500" /> Outliers Verification &amp; Exclusions
                </h3>

                {flaggedWells.length === 0 ? (
                  <p className="text-xs text-slate-500 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
                    No replicates were flagged as statistical outliers. Standard deviations across concentration groups are within normal variance.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-500 leading-relaxed">
                      The following replicates deviate significantly (&gt; 2.5 SD) from their group averages. You may optionally exclude confirmed technical outliers:
                    </p>

                    <div className="border border-slate-150 rounded-xl overflow-hidden text-xs">
                      <table className="w-full text-left font-mono">
                        <thead className="bg-slate-50 border-b border-slate-150">
                          <tr>
                            <th className="py-2 px-3">Well</th>
                            <th className="py-2 px-3">Concentration</th>
                            <th className="py-2 px-3">Raw OD</th>
                            <th className="py-2 px-3">Corrected OD</th>
                            <th className="py-2 px-3">Viability</th>
                            <th className="py-2 px-3">Reason / Details</th>
                            <th className="py-2 px-3 text-center">Exclude</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {flaggedWells.map((w, idx) => {
                            const key = `${w.row},${w.col}`;
                            const isExcluded = excludedWells.has(key);
                            return (
                              <tr
                                key={idx}
                                className={
                                  isExcluded ? 'bg-slate-50/50 text-slate-400' : 'hover:bg-slate-50'
                                }
                              >
                                <td className="py-2 px-3 font-bold text-slate-800">{w.wellName}</td>
                                <td className="py-2 px-3">
                                  {w.concentration === 0 ? 'Control' : `${w.concentration} ${activeUnit}`}
                                </td>
                                <td className="py-2 px-3">{w.rawAbsorbance.toFixed(3)}</td>
                                <td className="py-2 px-3 font-bold">
                                  {(w.correctedAbsorbance ?? 0).toFixed(3)}
                                </td>
                                <td className="py-2 px-3">{w.viabilityPercent?.toFixed(1)}%</td>
                                <td className="py-2 px-3 text-slate-500 text-[11px]">{w.flagReason}</td>
                                <td className="py-2 px-3 text-center">
                                  <input
                                    type="checkbox"
                                    checked={isExcluded}
                                    onChange={() => toggleWellExclusion(w.row, w.col)}
                                    className="w-4 h-4 text-emerald-800 border-slate-300 rounded focus:ring-emerald-700"
                                  />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Export PDF Report Button */}
              <div className="flex justify-center pt-2">
                <MttPdfReport
                  experiment={experiment}
                  analysisResult={analysisResult}
                  researcherName={user?.name || 'Researcher'}
                  unit={activeUnit}
                />
              </div>
            </>
          )}

          {/* Comments Section */}
          <CommentsSection
            experimentId={experiment.id}
            comments={[]}
            onCommentAdded={() => {}}
          />
        </div>
      )}
    </div>
  );
};
