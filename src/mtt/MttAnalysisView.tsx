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
  RotateCcw,
  BarChart3,
  FileSpreadsheet,
  Layers,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Calculator,
  Loader2,
  Trash2,
  Plus,
  Info,
  Sliders,
  Settings,
  Download,
} from 'lucide-react';

interface MttAnalysisViewProps {
  experiment: Experiment;
  initialAnalysis?: any;
  onAnalysisSaved?: () => void;
  onBack?: () => void;
}

export const MttAnalysisView: React.FC<MttAnalysisViewProps> = ({
  experiment,
  initialAnalysis,
  onAnalysisSaved,
  onBack,
}) => {
  const { token, user } = useAuth();
  const hasInitializedRef = useRef(false);

  // Stage 1: Setup values
  const [cellLine, setCellLine] = useState<string>(experiment.cell_line || 'MCF-7');
  const [compound, setCompound] = useState<string>(experiment.compound || 'Doxorubicin');
  const [unit, setUnit] = useState<string>('µM');
  const [incubationTime, setIncubationTime] = useState<string>('48 Hours');
  const [plateFormat, setPlateFormat] = useState<96 | 384>(96);
  const [replicatesCount, setReplicatesCount] = useState<number>(3);
  const [notes, setNotes] = useState<string>('');

  // Stage 2: Data spreadsheet values (rows of concentration + N replicates)
  const [rows, setRows] = useState<{ concentration: string; replicates: string[] }[]>([
    { concentration: 'Control', replicates: ['0.850', '0.842', '0.856'] },
    { concentration: '0.1', replicates: ['0.831', '0.826', '0.835'] },
    { concentration: '1', replicates: ['0.761', '0.754', '0.768'] },
    { concentration: '10', replicates: ['0.521', '0.515', '0.528'] },
    { concentration: '100', replicates: ['0.214', '0.221', '0.209'] }
  ]);
  const [blankValue, setBlankValue] = useState<string>('0.045');

  // Interactive outlier exclusions (storing well coordinate keys, e.g. "0,1" -> row 0, col 1)
  const [excludedWells, setExcludedWells] = useState<Set<string>>(new Set());

  // UI state
  const [showSetup, setShowSetup] = useState<boolean>(true);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [hasAnalyzed, setHasAnalyzed] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<MttAnalysisData | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [showAdvancedCharts, setShowAdvancedCharts] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize and populate if saved analysis exists
  useEffect(() => {
    if (hasInitializedRef.current) return;
    if (initialAnalysis?.data_json?.wells && initialAnalysis.data_json.wells.length > 0) {
      hasInitializedRef.current = true;
      const dbWells = initialAnalysis.data_json.wells as WellData[];
      setPlateFormat(initialAnalysis.data_json.plateFormat || 96);
      setNotes(initialAnalysis.data_json.notes || '');

      // Parse blank value
      const blankWells = dbWells.filter(w => w.type === 'blank');
      const meanBlank = blankWells.length > 0
        ? (blankWells.reduce((sum, w) => sum + w.rawAbsorbance, 0) / blankWells.length).toFixed(3)
        : '0.045';
      setBlankValue(meanBlank);

      // Extract controls
      const controlWells = dbWells.filter(w => w.type === 'control');
      controlWells.sort((a, b) => a.row - b.row);
      const ctrlAbs = controlWells.map(w => w.rawAbsorbance.toString());

      // Extract treatments
      const treatmentWells = dbWells.filter(w => w.type === 'treatment');
      const groups: { [conc: number]: { row: number; abs: number; type: string }[] } = {};
      treatmentWells.forEach(w => {
        const conc = w.concentration ?? 0;
        if (!groups[conc]) groups[conc] = [];
        groups[conc].push({ row: w.row, abs: w.rawAbsorbance, type: w.type });
      });

      const sortedConcs = Object.keys(groups).map(Number).sort((a, b) => a - b);
      let detectedReps = Math.max(controlWells.length, 3);
      sortedConcs.forEach(c => {
        detectedReps = Math.max(detectedReps, groups[c].length);
      });
      setReplicatesCount(detectedReps);

      // Construct rows
      const parsedRows: { concentration: string; replicates: string[] }[] = [];
      const formattedCtrl = [...ctrlAbs];
      while (formattedCtrl.length < detectedReps) formattedCtrl.push('');
      parsedRows.push({ concentration: 'Control', replicates: formattedCtrl });

      sortedConcs.forEach(c => {
        const reps = groups[c];
        reps.sort((a, b) => a.row - b.row);
        const repAbs = reps.map(r => r.abs.toString());
        while (repAbs.length < detectedReps) repAbs.push('');
        parsedRows.push({ concentration: c.toString(), replicates: repAbs });
      });

      // Keep track of excluded wells
      const currentExcluded = new Set<string>();
      dbWells.forEach(w => {
        if (w.notes === 'excluded') {
          currentExcluded.add(`${w.row},${w.col}`);
        }
      });

      setExcludedWells(currentExcluded);
      setRows(parsedRows);

      // Trigger automatic calculation for the loaded state
      setTimeout(() => {
        calculateMetrics(parsedRows, meanBlank, currentExcluded, true);
      }, 200);
    }
  }, [initialAnalysis]);

  // Adjust table replicates column size when count is edited in setup
  useEffect(() => {
    setRows(prev => prev.map(row => {
      const reps = [...row.replicates];
      if (reps.length < replicatesCount) {
        while (reps.length < replicatesCount) reps.push('');
      } else if (reps.length > replicatesCount) {
        reps.length = replicatesCount;
      }
      return { ...row, replicates: reps };
    }));
  }, [replicatesCount]);

  // Convert tabular UI state to standard WellData[] format
  const convertToWells = (
    tableRows: { concentration: string; replicates: string[] }[],
    blankVal: string,
    exclusions: Set<string>
  ): WellData[] => {
    const totalRows = plateFormat === 96 ? 8 : 16;
    const totalCols = plateFormat === 96 ? 12 : 24;
    const rowLabels = ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P'];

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
          rawAbsorbance: 0,
        });
      }
    }

    // Col 1 (index 0) = Blank
    const blankNum = parseFloat(blankVal) || 0.045;
    for (let r = 0; r < totalRows; r++) {
      const idx = r * totalCols + 0;
      wellsList[idx].type = 'blank';
      wellsList[idx].rawAbsorbance = blankNum;
    }

    const controlRow = tableRows.find(r => r.concentration.toLowerCase().startsWith('cont'));
    const treatments = tableRows.filter(r => !r.concentration.toLowerCase().startsWith('cont'));

    // Col 2 (index 1) = Control
    if (controlRow) {
      for (let r = 0; r < replicatesCount; r++) {
        if (r >= totalRows) break;
        const val = controlRow.replicates[r];
        if (val !== undefined && val !== '') {
          const idx = r * totalCols + 1;
          const isExcluded = exclusions.has(`${r},1`);
          wellsList[idx].type = isExcluded ? 'empty' : 'control';
          wellsList[idx].concentration = 0;
          wellsList[idx].rawAbsorbance = parseFloat(val) || 0;
          if (isExcluded) wellsList[idx].notes = 'excluded';
        }
      }
    }

    // Col 3+ = Treatments
    treatments.forEach((row, colIdx) => {
      const targetCol = colIdx + 2; // offset blank & control
      if (targetCol >= totalCols) return;

      const concVal = parseFloat(row.concentration) || 0;
      for (let r = 0; r < replicatesCount; r++) {
        if (r >= totalRows) break;
        const val = row.replicates[r];
        if (val !== undefined && val !== '') {
          const idx = r * totalCols + targetCol;
          const isExcluded = exclusions.has(`${r},${targetCol}`);
          wellsList[idx].type = isExcluded ? 'empty' : 'treatment';
          wellsList[idx].concentration = concVal;
          wellsList[idx].rawAbsorbance = parseFloat(val) || 0;
          if (isExcluded) wellsList[idx].notes = 'excluded';
        }
      }
    });

    return wellsList;
  };

  const calculateMetrics = async (
    currentRows = rows,
    currentBlank = blankValue,
    currentExclusions = excludedWells,
    isInitial = false
  ) => {
    if (currentRows.length < 3) {
      alert("Minimum 3 concentration groups required before allowing analysis.");
      return;
    }
    setIsAnalyzing(true);
    try {
      const wellsList = convertToWells(currentRows, currentBlank, currentExclusions);
      const res = await fetch('/api/mtt/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ wells: wellsList, plateFormat }),
      });
      const data = await res.json();
      if (res.ok && data.result) {
        setAnalysisResult(data.result);
        setHasAnalyzed(true);

        // Auto-save the user-entered values to database immediately (only on manual analyze runs)
        if (!isInitial) {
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
                  plateFormat,
                  wells: wellsList,
                  notes,
                },
              }),
            });
            if (onAnalysisSaved) onAnalysisSaved();
          } catch (saveErr) {
            console.error('Failed to auto-save analysis:', saveErr);
          }
        }

        setTimeout(() => {
          document.getElementById('mtt-results-section')?.scrollIntoView({ behavior: 'smooth' });
        }, 150);
      } else {
        alert(data.error || 'Failed to analyze values');
      }
    } catch (e: any) {
      alert('Error calculating: ' + e.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSave = async () => {
    if (!analysisResult) return;
    setIsSaving(true);
    setSaveMessage(null);
    try {
      const wellsList = convertToWells(rows, blankValue, excludedWells);
      const res = await fetch('/api/mtt/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          experiment_id: experiment.id,
          data: {
            plateFormat,
            wells: wellsList,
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
    const updated = [...rows];
    updated[rowIndex].replicates[repIndex] = val;
    setRows(updated);
  };

  const handleConcentrationChange = (rowIndex: number, val: string) => {
    const updated = [...rows];
    updated[rowIndex].concentration = val;
    setRows(updated);
  };

  const addRow = () => {
    const emptyReps = Array(replicatesCount).fill('');
    setRows([...rows, { concentration: '', replicates: emptyReps }]);
  };

  const deleteRow = (index: number) => {
    if (rows[index].concentration === 'Control') {
      alert("Cannot delete the Control row.");
      return;
    }
    setRows(rows.filter((_, i) => i !== index));
  };

  // Toggle outlier exclusion
  const toggleWellExclusion = (row: number, col: number) => {
    const key = `${row},${col}`;
    const updated = new Set(excludedWells);
    if (updated.has(key)) {
      updated.delete(key);
    } else {
      updated.add(key);
    }
    setExcludedWells(updated);
    
    // Automatically trigger recalculation with the updated exclusions
    calculateMetrics(rows, blankValue, updated);
  };

  // Drag and Drop File Handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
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
          alert("Failed to parse Excel file: " + err.message);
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
      const cleanText = text.replace(/^\uFEFF/, "");
      const lines = cleanText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (lines.length === 0) throw new Error("File is empty");

      // Find the header row index where the first column is exactly "Concentration (µM)"
      let headerRowIndex = -1;
      let header: string[] = [];

      for (let i = 0; i < lines.length; i++) {
        const parts = lines[i].split(/[,\t;]/).map(p => p.trim());
        if (parts.length > 0) {
          const firstCol = parts[0].replace(/['"]/g, ''); // strip any quotes
          if (
            firstCol === "Concentration (µM)" || 
            firstCol === "Concentration (um)" || 
            firstCol.toLowerCase() === "concentration (µm)" || 
            firstCol.toLowerCase() === "concentration (um)" ||
            firstCol.toLowerCase().startsWith("concentration")
          ) {
            headerRowIndex = i;
            header = parts;
            break;
          }
        }
      }

      // If we didn't find the explicit header, fallback to the first row as header
      if (headerRowIndex === -1) {
        headerRowIndex = 0;
        header = lines[0].split(/[,\t;]/).map(h => h.trim());
      }

      let concIdx = -1;
      let rep1Idx = -1;
      let rep2Idx = -1;
      let rep3Idx = -1;

      header.forEach((colName, idx) => {
        const lower = colName.toLowerCase();
        if (lower.startsWith('conc') || lower.startsWith('dose')) {
          concIdx = idx;
        } else if (lower.includes('rep') && lower.includes('1')) {
          rep1Idx = idx;
        } else if (lower.includes('rep') && lower.includes('2')) {
          rep2Idx = idx;
        } else if (lower.includes('rep') && lower.includes('3')) {
          rep3Idx = idx;
        }
      });

      // Fallbacks if not found by name
      if (concIdx === -1) concIdx = 0;
      if (rep1Idx === -1) rep1Idx = header.length > 1 ? 1 : -1;
      if (rep2Idx === -1) rep2Idx = header.length > 2 ? 2 : -1;
      if (rep3Idx === -1) rep3Idx = header.length > 3 ? 3 : -1;

      if (concIdx === -1 || rep1Idx === -1 || rep2Idx === -1 || rep3Idx === -1) {
        throw new Error("Could not find Concentration, Rep1, Rep2, and Rep3 columns in file header.");
      }

      const newRows: { concentration: string; replicates: string[] }[] = [];
      let hasControl = false;

      // Start parsing data rows AFTER the header row index
      for (let i = headerRowIndex + 1; i < lines.length; i++) {
        const parts = lines[i].split(/[,\t;]/).map(p => p.trim());
        if (parts.length < Math.max(concIdx, rep1Idx, rep2Idx, rep3Idx) + 1) continue;

        const rawConc = parts[concIdx] || "";
        const rawRep1 = parts[rep1Idx] || "";
        const rawRep2 = parts[rep2Idx] || "";
        const rawRep3 = parts[rep3Idx] || "";

        const parsedConc = parseFloat(rawConc);
        const isControlRow = !hasControl && (rawConc.toLowerCase() === 'control' || rawConc.toLowerCase() === 'ctrl' || parsedConc === 0);

        // Stop reading rows when the first cell is empty or does not contain a valid number (and is not control)
        const isValidNumber = !isNaN(parsedConc);
        if (!isControlRow && (!rawConc || !isValidNumber)) {
          break;
        }

        let concVal = rawConc;
        if (isControlRow) {
          concVal = "Control";
          hasControl = true;
        }

        // Validate replicate OD values are between 0.000 and 3.500
        const rep1Val = parseFloat(parts[rep1Idx]);
        const rep2Val = parseFloat(parts[rep2Idx]);
        const rep3Val = parseFloat(parts[rep3Idx]);

        if (isNaN(rep1Val) || rep1Val < 0 || rep1Val > 3.5) {
          throw new Error(`Row ${i + 1} (Concentration: ${rawConc}) has an invalid Rep1 OD value: "${parts[rep1Idx]}". Every OD value must be between 0.000 and 3.500.`);
        }
        if (isNaN(rep2Val) || rep2Val < 0 || rep2Val > 3.5) {
          throw new Error(`Row ${i + 1} (Concentration: ${rawConc}) has an invalid Rep2 OD value: "${parts[rep2Idx]}". Every OD value must be between 0.000 and 3.500.`);
        }
        if (isNaN(rep3Val) || rep3Val < 0 || rep3Val > 3.5) {
          throw new Error(`Row ${i + 1} (Concentration: ${rawConc}) has an invalid Rep3 OD value: "${parts[rep3Idx]}". Every OD value must be between 0.000 and 3.500.`);
        }

        newRows.push({
          concentration: concVal,
          replicates: [rep1Val.toFixed(3), rep2Val.toFixed(3), rep3Val.toFixed(3)]
        });
      }

      if (newRows.length === 0) throw new Error("No valid data rows found in spreadsheet.");

      setReplicatesCount(3);
      setRows(newRows);
    } catch (e: any) {
      alert("Failed to parse file: " + e.message);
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

  // Check if there are any flagged outliers from the backend
  const flaggedWells = analysisResult?.wells?.filter(w => w.isFlagged && w.viabilityPercent !== undefined) || [];

  return (
    <div id="mtt-workspace-root" className="space-y-6 max-w-7xl mx-auto">
      
      {/* 1. Header Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-mono uppercase tracking-wider font-bold">
              MTT Colorimetric Assay
            </span>
            <span className="text-xs text-slate-400">• Digital Workspace</span>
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
            disabled={isSaving || !hasAnalyzed}
            className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving...' : 'Save Workspace'}
          </button>
        </div>
      </div>

      {saveMessage && (
        <div className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
          saveMessage.includes('successfully') ? 'bg-emerald-50 text-emerald-800 border border-emerald-150' : 'bg-red-55 text-red-800 border border-red-150'
        }`}>
          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> {saveMessage}
        </div>
      )}

      {/* 2. Setup Section */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <button
          onClick={() => setShowSetup(!showSetup)}
          className="w-full p-4 flex items-center justify-between bg-slate-50 hover:bg-slate-100/70 transition border-b border-slate-150"
        >
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 font-mono">
            <Settings className="w-4 h-4 text-emerald-700" /> Stage 1: Assay Setup & Parameters
          </h3>
          {showSetup ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
        </button>

        {showSetup && (
          <div className="p-5 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 text-xs">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Cell Line</label>
              <input
                type="text"
                value={cellLine}
                onChange={(e) => setCellLine(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Compound/Drug</label>
              <input
                type="text"
                value={compound}
                onChange={(e) => setCompound(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Unit</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              >
                <option value="µM">µM</option>
                <option value="nM">nM</option>
                <option value="mM">mM</option>
                <option value="mg/mL">mg/mL</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Incubation</label>
              <input
                type="text"
                value={incubationTime}
                onChange={(e) => setIncubationTime(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Plate Format</label>
              <select
                value={plateFormat}
                onChange={(e) => setPlateFormat(Number(e.target.value) as any)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
              >
                <option value={96}>96-Well</option>
                <option value={384}>384-Well</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Replicates (N)</label>
              <input
                type="number"
                min="2"
                max="8"
                value={replicatesCount}
                onChange={(e) => setReplicatesCount(Math.max(2, Math.min(8, parseInt(e.target.value) || 3)))}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Blank OD</label>
              <input
                type="number"
                step="0.001"
                value={blankValue}
                onChange={(e) => setBlankValue(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold font-mono"
                placeholder="Background"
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
                  <th className="py-2 pr-4 min-w-[130px]">Concentration ({unit})</th>
                  {Array.from({ length: replicatesCount }).map((_, idx) => (
                    <th key={idx} className="py-2 px-2">Rep {idx + 1}</th>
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
                            value={row.concentration}
                            onChange={(e) => handleConcentrationChange(rIdx, e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-semibold font-mono text-slate-800"
                            placeholder="Dose"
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
              Skip typing! Upload your plate-reader file. The spreadsheet should have concentrations in the first column and replicates in the subsequent columns.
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
                Drag & Drop Excel/CSV File or Click to Browse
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
            <div>Concentration, Rep 1, Rep 2, Rep 3</div>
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
              <span>RUNNING BIOMETRIC ANALYSIS & SIGMOID FIT...</span>
            </>
          ) : (
            <>
              <FlaskConical className="w-6 h-6 text-[#4ade80]" />
              <span>RUN ANALYSIS & FIT CURVE</span>
            </>
          )}
        </button>
      </div>

      {/* 5. Results Section (Only visible after analysis is completed) */}
      {hasAnalyzed && analysisResult && (
        <div id="mtt-results-section" className="space-y-6 pt-6 border-t border-slate-200">
          
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#1a3321] flex items-center gap-2">
                <BarChart3 className="w-6 h-6 text-[#2d5a3c]" /> Stage 4: Results & Curve-Fitting Analytics
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Visualizing Potency (IC₅₀), replicates variation, cell viability drops, and assay quality diagnostics.
              </p>
            </div>
          </div>

          {/* Anomaly Warnings */}
          {analysisResult.isNonMonotonic && (
            <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl flex items-start gap-3 text-xs leading-relaxed shadow-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block mb-1">Dose-Response Anomaly Flagged</span>
                <p>{analysisResult.nonMonotonicMessage || "Non-monotonic dose-response detected. Please review the raw data before interpreting the curve or IC50."}</p>
              </div>
            </div>
          )}

          {analysisResult.ic50Result?.status === 'unreliable' && (
            <div className="p-4 bg-red-50 border border-red-200 text-red-900 rounded-2xl flex items-start gap-3 text-xs leading-relaxed shadow-sm">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block mb-1">Dose-Response Fit Unreliable</span>
                <p>{analysisResult.ic50Result.message || "IC50 could not be reliably estimated from the available data."}</p>
              </div>
            </div>
          )}

          {analysisResult.ic50Result?.status === 'questionable' && !analysisResult.isNonMonotonic && (
            <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl flex items-start gap-3 text-xs leading-relaxed shadow-sm">
              <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block mb-1">Model Fit Quality Flagged</span>
                <p>{analysisResult.ic50Result.message || "Model fit quality is questionable. Review experimental data before interpreting IC50."}</p>
              </div>
            </div>
          )}

          {/* KPI Dashboard */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-slate-500 text-[10px] block uppercase font-bold tracking-wider mb-1">
                {analysisResult.ic50Result?.status === 'unreliable' ? 'Estimated IC₅₀' : 'Calculated Potency'}
              </span>
              {analysisResult.ic50Result?.status === 'unreliable' ? (
                <span className="text-amber-700 font-bold text-sm block mt-1 leading-tight">
                  {analysisResult.ic50Result?.ic50 !== undefined ? `${analysisResult.ic50Result.ic50} ${unit} (graphical estimate)` : 'N/A'}
                </span>
              ) : (
                <span className="text-emerald-800 font-bold text-2xl">
                  {analysisResult.ic50Result?.ic50 !== undefined && analysisResult.ic50Result?.ic50 !== null ? `${analysisResult.ic50Result.ic50} ${unit}` : 'N/A'}
                </span>
              )}
              <span className="text-[10px] text-slate-400 block mt-1">Half-maximal response (IC₅₀)</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-slate-500 text-[10px] block uppercase font-bold tracking-wider mb-1">95% Confidence Bounds</span>
              <span className="text-slate-800 font-bold text-base">
                {analysisResult.ic50Result?.status === 'unreliable' ? 'N/A' : `${analysisResult.ic50Result?.ci95Low} – ${analysisResult.ic50Result?.ci95High} ${unit}`}
              </span>
              <span className="text-[10px] text-slate-400 block mt-2">True IC₅₀ statistical range</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-slate-500 text-[10px] block uppercase font-bold tracking-wider mb-1">Fit Quality (R²)</span>
              <span className="text-slate-800 font-bold text-2xl">{analysisResult.ic50Result?.r2 || '0.00'}</span>
              <span className="text-[10px] text-slate-400 block mt-1">Model goodness of fit</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-slate-500 text-[10px] block uppercase font-bold tracking-wider mb-1">Assay Quality (Z'-Score)</span>
              <span className={`font-bold text-lg ${analysisResult.stats?.zFactor && analysisResult.stats.zFactor >= 0.5 ? 'text-emerald-700' : 'text-amber-600'}`}>
                {analysisResult.stats?.zFactor || '0.00'}
              </span>
              <span className="text-[10px] text-slate-400 block mt-2">
                {analysisResult.stats?.zFactorQuality || 'Marginal'} (&gt;0.5 = excellent assay quality)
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
              />
            </div>
            
            <div className="space-y-6">
              <ViabilityBarChart groupStats={analysisResult.stats?.groupStats || []} />
              <CytotoxicityBarChart groupStats={analysisResult.stats?.groupStats || []} />
            </div>
          </div>

          {/* Collapsed Advanced Charts Section for PDF exports compatibility */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              onClick={() => setShowAdvancedCharts(!showAdvancedCharts)}
              className="w-full p-3.5 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between text-xs font-bold text-slate-700 font-mono"
            >
              <span>Advanced Charts (Click to expand)</span>
              {showAdvancedCharts ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            
            {/* Always rendered in DOM but height-collapsed so PDF generator can read by ID */}
            <div className={`p-5 space-y-6 ${showAdvancedCharts ? 'block' : 'block absolute left-[-9999px] top-[-9999px] w-[800px] opacity-0 pointer-events-none'}`}>
              <div id="chart-mtt-mean-sd-wrapper">
                <MeanSdLineChart groupStats={analysisResult.stats?.groupStats || []} />
              </div>
              <div id="chart-mtt-dual-line-wrapper">
                <DualLineChart
                  groupStats={analysisResult.stats?.groupStats || []}
                  ic50Value={analysisResult.ic50Result?.ic50}
                />
              </div>
            </div>
          </div>

          {/* Compact Results Table */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 font-mono">
              <Layers className="w-4 h-4 text-emerald-700" /> Compact Summary Statistics Table
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="text-slate-500 uppercase tracking-wider text-[9px] border-b border-slate-100">
                    <th className="py-2 pr-2">Concentration</th>
                    <th className="py-2 px-2 text-center">n</th>
                    <th className="py-2 px-2">Mean OD (Abs)</th>
                    <th className="py-2 px-2">SD (OD)</th>
                    <th className="py-2 px-2">SEM (OD)</th>
                    <th className="py-2 px-2">Mean Viability (%)</th>
                    <th className="py-2 px-2">SD (%)</th>
                    <th className="py-2 px-2">SEM (%)</th>
                    <th className="py-2 px-2">Cytotoxicity (%)</th>
                    <th className="py-2 text-right">Significance (adj. p)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {analysisResult.stats?.groupStats?.map((g: any, idx) => {
                    const cytotoxicity = Math.max(0, 100 - g.meanViability).toFixed(2);
                    return (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-2.5 font-bold text-slate-900 font-sans">{g.groupName}</td>
                        <td className="py-2.5 px-2 text-center font-sans">{g.n}</td>
                        <td className="py-2.5 px-2">{g.meanOD !== undefined ? g.meanOD.toFixed(4) : '0.0000'}</td>
                        <td className="py-2.5 px-2 text-slate-500">±{g.sdOD !== undefined ? g.sdOD.toFixed(4) : '0.0000'}</td>
                        <td className="py-2.5 px-2 text-slate-500">±{g.semOD !== undefined ? g.semOD.toFixed(4) : '0.0000'}</td>
                        <td className="py-2.5 px-2 text-emerald-800 font-bold">{g.meanViability.toFixed(2)}%</td>
                        <td className="py-2.5 px-2 text-slate-500">±{g.sdViability !== undefined ? g.sdViability.toFixed(2) : g.sd.toFixed(2)}%</td>
                        <td className="py-2.5 px-2 text-slate-500">±{g.semViability !== undefined ? g.semViability.toFixed(2) : g.sem.toFixed(2)}%</td>
                        <td className="py-2.5 px-2 text-red-700 font-bold">{cytotoxicity}%</td>
                        <td className="py-2.5 text-right font-sans">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                            g.significance === 'ns' ? 'bg-slate-100 text-slate-600' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {g.significance === 'ns' ? `p = ${g.pValueVsControl} (ns)` : `p = ${g.pValueVsControl} (${g.significance})`}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-150 text-[10px] text-slate-500 font-mono leading-relaxed">
              <span className="font-bold text-slate-700 block mb-0.5">Statistical & Formula Disclosures:</span>
              <p>• **Blank Correction**: Corrected OD = Raw OD - Blank OD (Mean Blank = {analysisResult.blankAbsorbanceMean} OD).</p>
              <p>• **Cell Viability**: ((Sample Mean Corrected OD) / (Control Mean Corrected OD)) × 100. Control group viability is normalized to exactly 100.00%.</p>
              <p>• **Cytotoxicity**: 100 - Viability (%). A derived measure representing metabolic shutdown as a proxy for cell death.</p>
              <p>• **Statistical Comparisons**: Unpaired two-sample t-test comparing each treatment group to control. $p$-values are adjusted using **Bonferroni multiple-comparison correction** ($M = {analysisResult.stats?.groupStats ? analysisResult.stats.groupStats.length - 1 : 1}$ comparison groups).</p>
            </div>
          </div>

          {/* Outlier Exclusion Manager */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 font-mono">
              <AlertTriangle className="w-4 h-4 text-amber-500" /> Outliers Verification & Exclusions
            </h3>
            
            {flaggedWells.length === 0 ? (
              <p className="text-xs text-slate-500 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
                No replicates were flagged as statistical outliers. Standard deviations across concentration groups are within normal variance.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 leading-relaxed">
                  The following replicates have absorbance values that deviate significantly from their group averages (outliers). You can choose to exclude them from the analysis by checking the boxes:
                </p>

                <div className="border border-slate-150 rounded-xl overflow-hidden text-xs">
                  <table className="w-full text-left font-mono">
                    <thead className="bg-slate-50 border-b border-slate-150">
                      <tr>
                        <th className="py-2 px-3">Well</th>
                        <th className="py-2 px-3">Concentration</th>
                        <th className="py-2 px-3">Absorbance</th>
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
                          <tr key={idx} className={isExcluded ? 'bg-slate-50/50 text-slate-400' : 'hover:bg-slate-50'}>
                            <td className="py-2 px-3 font-bold text-slate-800">{w.wellName}</td>
                            <td className="py-2 px-3">{w.concentration === 0 ? 'Control' : `${w.concentration} ${unit}`}</td>
                            <td className="py-2 px-3 font-bold">{w.rawAbsorbance.toFixed(3)}</td>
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
            />
          </div>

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
