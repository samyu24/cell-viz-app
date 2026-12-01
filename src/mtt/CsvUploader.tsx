import React, { useState } from 'react';
import { Upload, FileSpreadsheet, Check, AlertCircle } from 'lucide-react';
import { WellData } from '../types/index.js';

interface CsvUploaderProps {
  plateFormat: 96 | 384;
  onDataParsed: (parsedWells: WellData[]) => void;
}

export const CsvUploader: React.FC<CsvUploaderProps> = ({
  plateFormat,
  onDataParsed,
}) => {
  const [csvText, setCsvText] = useState<string>('');
  const [status, setStatus] = useState<string | null>(null);

  const rowsCount = plateFormat === 96 ? 8 : 16;
  const colsCount = plateFormat === 96 ? 12 : 24;
  const rowLabels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'];

  const parseCsv = () => {
    if (!csvText.trim()) {
      setStatus('Please paste or upload microplate CSV absorbance data.');
      return;
    }

    try {
      const lines = csvText.trim().split('\n').map((l) => l.split(/[,;\t]/).map((c) => c.trim()));
      const newWells: WellData[] = [];

      let dataRowStart = 0;
      // Look for first row containing numbers
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].some((cell) => !isNaN(parseFloat(cell)) && parseFloat(cell) > 0)) {
          dataRowStart = i;
          break;
        }
      }

      for (let r = 0; r < rowsCount; r++) {
        const lineIndex = dataRowStart + r;
        const line = lines[lineIndex] || [];

        for (let c = 0; c < colsCount; c++) {
          const wellName = `${rowLabels[r]}${c + 1}`;
          // Extract cell value, skipping row label column if present
          let rawVal = 0.5;
          const valCell = line[c + 1] || line[c];
          if (valCell && !isNaN(parseFloat(valCell))) {
            rawVal = Math.max(0, parseFloat(valCell));
          }

          let type: WellData['type'] = 'treatment';
          if (c === 0) type = 'blank';
          if (c === 1) type = 'control';

          newWells.push({
            row: r,
            col: c,
            rowLabel: rowLabels[r],
            colLabel: (c + 1).toString(),
            wellName,
            type,
            rawAbsorbance: Number(rawVal.toFixed(4)),
          });
        }
      }

      onDataParsed(newWells);
      setStatus(`Successfully loaded ${newWells.length} microplate absorbance records.`);
    } catch (err: any) {
      setStatus('Error parsing CSV format. Please ensure data is structured as an 8x12 or 16x24 matrix.');
    }
  };

  const loadSampleData = () => {
    let sample = 'A,0.045,0.820,0.790,0.720,0.610,0.480,0.320,0.180,0.090,0.060,0.050,0.048\n';
    sample += 'B,0.046,0.835,0.800,0.730,0.620,0.490,0.330,0.190,0.095,0.062,0.051,0.047\n';
    sample += 'C,0.044,0.810,0.780,0.710,0.600,0.470,0.310,0.175,0.088,0.058,0.049,0.046\n';
    sample += 'D,0.045,0.825,0.795,0.725,0.615,0.485,0.325,0.185,0.092,0.061,0.050,0.048\n';
    sample += 'E,0.047,0.840,0.810,0.740,0.630,0.500,0.340,0.200,0.100,0.065,0.052,0.049\n';
    sample += 'F,0.043,0.805,0.775,0.705,0.595,0.465,0.305,0.170,0.085,0.055,0.048,0.045\n';
    sample += 'G,0.045,0.818,0.785,0.718,0.608,0.478,0.318,0.180,0.089,0.059,0.049,0.047\n';
    sample += 'H,0.046,0.828,0.792,0.722,0.612,0.482,0.322,0.182,0.091,0.060,0.050,0.048\n';

    setCsvText(sample);
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
          <h3 className="text-base font-bold text-slate-900">
            Import Spectrophotometer Microplate Data
          </h3>
        </div>
        <button
          type="button"
          onClick={loadSampleData}
          className="text-xs text-emerald-700 hover:underline font-semibold"
        >
          Paste Sample 96-Well Matrix
        </button>
      </div>

      <p className="text-xs text-slate-500">
        Paste comma/tab separated raw Absorbance OD values from BioTek, Tecan, or Molecular Devices readers.
      </p>

      {status && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
            status.includes('Successfully')
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-amber-50 text-amber-800 border border-amber-200'
          }`}
        >
          {status.includes('Successfully') ? <Check className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-amber-600" />}
          {status}
        </div>
      )}

      <textarea
        id="csv-import-textarea"
        rows={6}
        value={csvText}
        onChange={(e) => setCsvText(e.target.value)}
        placeholder="A, 0.045, 0.820, 0.790, 0.720, 0.610..."
        className="w-full p-3 font-mono text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-600 focus:outline-none bg-slate-50"
      />

      <button
        id="parse-csv-submit-btn"
        type="button"
        onClick={parseCsv}
        className="w-full py-2.5 bg-[#0d1f13] hover:bg-emerald-950 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition"
      >
        <Upload className="w-4 h-4" /> Parse & Map Microplate Matrix
      </button>
    </div>
  );
};
