import React from 'react';
import { Experiment } from '../../types/index.js';
import {
  FlaskConical,
  Microscope,
  Dna,
  Pill,
  UserCheck,
  Calendar,
  Layers,
  Activity,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  TrendingDown,
  BarChart3,
  FileText,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { Sparkline } from '../../shared/Sparkline.tsx';

interface OverviewSectionProps {
  experiment: Experiment;
  analysis: any;
  onNavigateTab: (tabKey: string) => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  experiment,
  analysis,
  onNavigateTab,
}) => {
  const dataObj = analysis?.data_json
    ? typeof analysis.data_json === 'string'
      ? JSON.parse(analysis.data_json)
      : analysis.data_json
    : null;

  const cellLine = experiment.cell_line || (experiment.type === 'mtt' ? 'HeLa' : 'U87-MG');
  const compound = experiment.compound || (experiment.type === 'mtt' ? 'Doxorubicin' : 'Calcein-AM / PI');
  const pi = experiment.principal_investigator || experiment.owner_email?.split('@')[0] || 'S. Samyuktha';
  const status = experiment.status || 'In Progress';
  const numConcs = experiment.num_concentrations || (dataObj?.stats?.groupStats?.length || 8);
  const numReps = experiment.num_replicates || 3;

  const resolvedUnit =
    dataObj?.concentrationUnit ||
    experiment.concentration_unit ||
    (() => {
      try {
        const s = localStorage.getItem(`cellviz_exp_info_meta_${experiment.id}`);
        return s ? JSON.parse(s)?.concentrationUnit || 'µM' : 'µM';
      } catch {
        return 'µM';
      }
    })();

  const ic50Val = dataObj?.ic50Result ? dataObj.ic50Result.ic50 : experiment.ic50;
  const isIc50Calculable =
    !dataObj?.validationError &&
    dataObj?.ic50Result?.calculable !== false &&
    ic50Val !== undefined &&
    ic50Val !== null;
  const r2Val = dataObj?.ic50Result?.r2;
  const zFactorVal = dataObj?.stats?.zFactor;
  const avgViability =
    dataObj?.summary?.avgViabilityPercent !== undefined
      ? dataObj.summary.avgViabilityPercent
      : analysis?.viability !== undefined && analysis?.viability !== null
      ? analysis.viability
      : experiment.avg_viability ?? null;

  const fluoMethod = dataObj?.summary?.analysisMethod || dataObj?.images?.[0]?.analysisMethod;

  let sparklinePoints: number[] = [];
  if (experiment.type === 'mtt' && dataObj?.stats?.groupStats) {
    sparklinePoints = dataObj.stats.groupStats.map((g: any) => g.meanViability);
  } else if (experiment.type === 'fluorescence' && dataObj?.images) {
    sparklinePoints = dataObj.images.map((img: any) => img.counts?.viabilityPercent ?? 0);
  }

  return (
    <div className="space-y-6">
      {/* Key Metric Highlights Header */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {experiment.type === 'mtt' ? (
          <>
            {/* MTT Metric 1: IC50 */}
            <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono font-bold text-[#8da494] uppercase tracking-wider">
                  IC₅₀ Concentration
                </div>
                <div className="text-2xl font-black text-[#1a3321] font-mono mt-1">
                  {isIc50Calculable
                    ? `${ic50Val} ${resolvedUnit}`
                    : dataObj?.ic50Result?.calculable === false
                    ? 'Not Calculable'
                    : 'N/A'}
                </div>
                <div className="text-[11px] text-[#2d5a3c] font-semibold mt-0.5 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-[#2d5a3c]" />{' '}
                  {dataObj?.ic50Result?.calculable === false ? 'Insufficient / non-convergent fit' : '4-PL Sigmoidal Model'}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] flex items-center justify-center shrink-0">
                <TrendingDown className="w-5 h-5" />
              </div>
            </div>

            {/* MTT Metric 2: Z'-Factor */}
            <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono font-bold text-[#8da494] uppercase tracking-wider">
                  Assay Quality (Z′-Factor)
                </div>
                <div className="text-2xl font-black text-[#1a3321] font-mono mt-1">
                  {zFactorVal !== undefined && zFactorVal !== null ? zFactorVal : 'N/A'}
                </div>
                <div className="text-[11px] text-[#2d5a3c] font-semibold mt-0.5">
                  {zFactorVal !== undefined && zFactorVal !== null ? (zFactorVal > 0.5 ? 'Excellent Assay (Z′ > 0.5)' : 'Marginal Quality') : 'No data uploaded'}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
            </div>

            {/* MTT Metric 3: R2 */}
            <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono font-bold text-[#8da494] uppercase tracking-wider">
                  Fit Quality (R²)
                </div>
                <div className="text-2xl font-black text-[#1a3321] font-mono mt-1">
                  {r2Val !== undefined && r2Val !== null ? r2Val : 'N/A'}
                </div>
                <div className="text-[11px] text-[#2d5a3c] font-semibold mt-0.5">
                  {r2Val !== undefined && r2Val !== null ? 'High Curve Precision' : 'No data uploaded'}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] flex items-center justify-center shrink-0">
                <BarChart3 className="w-5 h-5" />
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Fluorescence Metric 1: Mean Viability */}
            <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono font-bold text-[#8da494] uppercase tracking-wider">
                  Mean Viability
                </div>
                <div className="text-2xl font-black text-[#1a3321] font-mono mt-1">
                  {avgViability !== null && avgViability !== undefined ? `${avgViability}%` : 'N/A'}
                </div>
                <div className="text-[11px] text-[#2d5a3c] font-semibold mt-0.5 flex items-center gap-1">
                  <Activity className="w-3 h-3 text-[#2d5a3c]" />{' '}
                  {fluoMethod === 'yolo'
                    ? 'YOLO Inference'
                    : fluoMethod === 'channel_fallback'
                    ? 'Fallback Channel Analysis'
                    : 'Cytometry Count Ratio'}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] flex items-center justify-center shrink-0">
                <Activity className="w-5 h-5" />
              </div>
            </div>

            {/* Fluorescence Metric 2: Live Cells */}
            <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono font-bold text-[#8da494] uppercase tracking-wider">
                  Total Live Cells
                </div>
                <div className="text-2xl font-black text-[#1a3321] font-mono mt-1">
                  {dataObj?.summary?.totalLiveCells !== undefined ? dataObj.summary.totalLiveCells : 'N/A'}
                </div>
                <div className="text-[11px] text-[#2d5a3c] font-semibold mt-0.5">
                  Calcein-AM Positive
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#2d5a3c] border border-[#d1e0d6] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
            </div>

            {/* Fluorescence Metric 3: Dead Cells */}
            <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono font-bold text-[#8da494] uppercase tracking-wider">
                  Total Dead Cells
                </div>
                <div className="text-2xl font-black text-red-700 font-mono mt-1">
                  {dataObj?.summary?.totalDeadCells !== undefined ? dataObj.summary.totalDeadCells : 'N/A'}
                </div>
                <div className="text-[11px] text-red-800 font-semibold mt-0.5">
                  Propidium Iodide Positive
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-red-50 text-red-700 border border-red-200 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
            </div>
          </>
        )}

        {/* Global Metric 4: Assay Status */}
        <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-mono font-bold text-[#8da494] uppercase tracking-wider">
              {experiment.type === 'mtt' ? 'Assay Status' : 'Microscopy Status'}
            </div>
            <div className="text-base font-bold text-[#1a3321] font-mono mt-1 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              {status}
            </div>
            <div className="text-[11px] text-[#8da494] font-mono mt-0.5">
              Updated {new Date(experiment.updated_at).toLocaleDateString()}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Grid: Metadata & Viability Curve Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Experiment Metadata Summary */}
        <div className="bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[#f0f4f1] pb-3">
            <h3 className="text-sm font-bold text-[#1a3321] flex items-center gap-2">
              <Dna className="w-4 h-4 text-[#2d5a3c]" /> Project Specification
            </h3>
            <button
              onClick={() => onNavigateTab('info')}
              className="text-[11px] text-[#2d5a3c] font-mono font-semibold hover:underline"
            >
              Edit Details →
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between items-center py-1.5 border-b border-[#f0f4f1]">
              <span className="text-[#8da494] font-mono">Cell Line:</span>
              <span className="font-bold text-[#1a3321] bg-[#eef5f1] px-2 py-0.5 rounded border border-[#d1e0d6]">
                {cellLine}
              </span>
            </div>

            <div className="flex justify-between items-center py-1.5 border-b border-[#f0f4f1]">
              <span className="text-[#8da494] font-mono">Treatment Compound:</span>
              <span className="font-bold text-[#1a3321] bg-[#eef5f1] px-2 py-0.5 rounded border border-[#d1e0d6]">
                {compound}
              </span>
            </div>

            <div className="flex justify-between items-center py-1.5 border-b border-[#f0f4f1]">
              <span className="text-[#8da494] font-mono">Principal Investigator:</span>
              <span className="font-bold text-[#1a3321]">{pi}</span>
            </div>

            <div className="flex justify-between items-center py-1.5 border-b border-[#f0f4f1]">
              <span className="text-[#8da494] font-mono">Dose-Response Setup:</span>
              <span className="font-semibold text-[#1a3321] font-mono">
                {numConcs} concs × {numReps} replicates
              </span>
            </div>

            <div className="flex justify-between items-center py-1.5 border-b border-[#f0f4f1]">
              <span className="text-[#8da494] font-mono">Assay Methodology:</span>
              <span className="font-mono font-bold text-[#2d5a3c]">
                {experiment.type === 'mtt' ? 'MTT Absorbance (570nm)' : 'Calcein-AM / PI Cytometry'}
              </span>
            </div>

            <div className="flex justify-between items-center py-1.5">
              <span className="text-[#8da494] font-mono">Created Date:</span>
              <span className="font-mono text-[#1a3321]">
                {new Date(experiment.created_at).toLocaleDateString()}
              </span>
            </div>
          </div>

          {experiment.description && (
            <div className="p-3 bg-[#f9fbf9] rounded-lg border border-[#d1e0d6] text-xs">
              <div className="text-[10px] font-mono font-bold text-[#8da494] uppercase mb-1">
                Study Objectives & Protocol Notes
              </div>
              <p className="text-[#1a3321] leading-relaxed italic">{experiment.description}</p>
            </div>
          )}
        </div>

        {/* Viability Sparkline & Response Profile */}
        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-[#d1e0d6] shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-[#f0f4f1] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1a3321] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#2d5a3c]" /> Cytotoxicity Profile Overview
              </h3>
              <p className="text-[11px] text-[#8da494] mt-0.5">
                Dose-dependent cell viability response curve across concentrations
              </p>
            </div>
            <button
              onClick={() => onNavigateTab(experiment.type === 'mtt' ? 'mtt-analysis' : 'fluorescence')}
              className="px-3 py-1.5 bg-[#0d1f13] hover:bg-[#1a3321] text-white text-xs font-mono font-bold rounded-lg transition flex items-center gap-1.5"
            >
              FULL ANALYSIS <ArrowRight className="w-3.5 h-3.5 text-[#4ade80]" />
            </button>
          </div>

          {/* Sparkline Visual */}
          {/* Sparkline Visual */}
          <div className="p-6 bg-[#f9fbf9] rounded-xl border border-[#d1e0d6] flex flex-col items-center justify-center space-y-3 min-h-[170px]">
            {sparklinePoints.length > 0 ? (
              <>
                <div className="text-xs font-mono font-bold text-[#2d5a3c]">
                  {experiment.type === 'mtt'
                    ? `Viability Response Curve (${sparklinePoints.length} Dose Points)`
                    : `Viability Response Curve (${sparklinePoints.length} Image Field(s))`}
                </div>
                <Sparkline data={sparklinePoints} width={360} height={100} color="#2d5a3c" />
                <div className="flex justify-between w-full max-w-sm text-[10px] font-mono text-[#8da494]">
                  <span>
                    {experiment.type === 'mtt' && dataObj?.stats?.groupStats?.length
                      ? `Min (${dataObj.stats.groupStats[0].concentration} ${resolvedUnit})`
                      : experiment.type === 'mtt'
                      ? `Control (0 ${resolvedUnit})`
                      : 'First Image'}
                  </span>
                  <span>
                    {experiment.type === 'mtt' && dataObj?.stats?.groupStats?.length
                      ? `Max (${dataObj.stats.groupStats[dataObj.stats.groupStats.length - 1].concentration} ${resolvedUnit})`
                      : experiment.type === 'mtt'
                      ? `Max (${resolvedUnit})`
                      : 'Latest Image'}
                  </span>
                </div>
              </>
            ) : (
              <div className="text-center space-y-2 py-2">
                <ShieldAlert className="w-8 h-8 text-[#8da494] mx-auto animate-pulse" />
                <div className="text-xs font-mono font-bold text-[#1a3321]">No Analysis Data Available</div>
                <p className="text-[11px] text-[#8da494] max-w-xs">
                  {experiment.type === 'mtt'
                    ? 'Go to MTT Data & Analysis to upload your plate readings and run the curve fitting model.'
                    : 'Go to Fluorescence Microscopy to upload your multi-channel images and perform automated cytometry counting.'}
                </p>
              </div>
            )}
          </div>

          {/* Direct Workflow Shortcuts */}
          <div>
            <div className="text-[10px] font-mono font-bold text-[#8da494] uppercase tracking-wider mb-2">
              Workspace Direct Navigation
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
              {experiment.type === 'mtt' ? (
                <>
                  <button
                    onClick={() => onNavigateTab('plate-layout')}
                    className="p-2.5 bg-[#eef5f1] hover:bg-[#d1e0d6] border border-[#d1e0d6] rounded-lg text-left text-[#1a3321] transition"
                  >
                    <div className="font-bold">🧫 Plate Layout</div>
                    <div className="text-[10px] text-[#8da494]">Configure controls</div>
                  </button>

                  <button
                    onClick={() => onNavigateTab('mtt-analysis')}
                    className="p-2.5 bg-[#eef5f1] hover:bg-[#d1e0d6] border border-[#d1e0d6] rounded-lg text-left text-[#1a3321] transition"
                  >
                    <div className="font-bold">🧪 MTT Analysis</div>
                    <div className="text-[10px] text-[#8da494]">Absorbance values</div>
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => onNavigateTab('fluorescence')}
                    className="p-2.5 bg-[#eef5f1] hover:bg-[#d1e0d6] border border-[#d1e0d6] rounded-lg text-left text-[#1a3321] transition"
                  >
                    <div className="font-bold">🔬 Image upload</div>
                    <div className="text-[10px] text-[#8da494]">Cytometry counting</div>
                  </button>

                  <button
                    onClick={() => onNavigateTab('activity')}
                    className="p-2.5 bg-[#eef5f1] hover:bg-[#d1e0d6] border border-[#d1e0d6] rounded-lg text-left text-[#1a3321] transition"
                  >
                    <div className="font-bold">⏱️ Activity Log</div>
                    <div className="text-[10px] text-[#8da494]">Audit entries</div>
                  </button>
                </>
              )}

              <button
                onClick={() => onNavigateTab('reports')}
                className="p-2.5 bg-[#eef5f1] hover:bg-[#d1e0d6] border border-[#d1e0d6] rounded-lg text-left text-[#1a3321] transition"
              >
                <div className="font-bold">📄 Publication</div>
                <div className="text-[10px] text-[#8da494]">Export PDF report</div>
              </button>

              <button
                onClick={() => onNavigateTab('files')}
                className="p-2.5 bg-[#eef5f1] hover:bg-[#d1e0d6] border border-[#d1e0d6] rounded-lg text-left text-[#1a3321] transition"
              >
                <div className="font-bold">📁 Attachments</div>
                <div className="text-[10px] text-[#8da494]">Upload documents</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
