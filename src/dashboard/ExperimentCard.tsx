import React from 'react';
import { Experiment } from '../types/index.js';
import {
  FlaskConical,
  Microscope,
  Users,
  ChevronRight,
  Trash2,
  Calendar,
  Dna,
  Pill,
  UserCheck,
  Layers,
  Image as ImageIcon,
  Activity,
  Sparkles,
  FileCheck2,
} from 'lucide-react';
import { Sparkline } from '../shared/Sparkline.tsx';

interface ExperimentCardProps {
  experiment: Experiment & { latestAnalysis?: any };
  onSelectExperiment: (exp: Experiment) => void;
  onDeleteExperiment: (expId: string, e: React.MouseEvent) => void;
  onManageCollaborators?: (expId: string, e: React.MouseEvent) => void;
}

export const ExperimentCard: React.FC<ExperimentCardProps> = ({
  experiment,
  onSelectExperiment,
  onDeleteExperiment,
  onManageCollaborators,
}) => {
  const analysis = experiment.latestAnalysis;
  const dataObj = analysis?.data_json
    ? typeof analysis.data_json === 'string'
      ? JSON.parse(analysis.data_json)
      : analysis.data_json
    : null;

  // Derive counts and metrics
  const cellLine = experiment.cell_line || (experiment.type === 'mtt' ? 'HeLa' : 'U87-MG');
  const compound = experiment.compound || (experiment.type === 'mtt' ? 'Doxorubicin' : 'Calcein-AM / PI');
  const pi = experiment.principal_investigator || experiment.owner_email?.split('@')[0] || 'S. Samyuktha';
  const status = experiment.status || 'In Progress';
  const numConcs = experiment.num_concentrations || (dataObj?.stats?.groupStats?.length || 8);
  const numReps = experiment.num_replicates || 3;
  const numImages = experiment.num_images || (experiment.type === 'fluorescence' ? (dataObj?.images?.length || 4) : 0);

  let sparklinePoints: number[] = [100, 94, 82, 54, 28, 8];
  if (experiment.type === 'mtt' && dataObj?.stats?.groupStats) {
    sparklinePoints = dataObj.stats.groupStats.map((g: any) => g.meanViability);
  } else if (experiment.type === 'fluorescence' && dataObj?.images) {
    sparklinePoints = dataObj.images.map((img: any) => img.counts?.viabilityPercent || 85);
  }

  const ic50Val = dataObj?.ic50Result ? dataObj.ic50Result.ic50 : experiment.ic50;
  const fluoViab =
    dataObj?.summary?.avgViabilityPercent !== undefined
      ? dataObj.summary.avgViabilityPercent
      : analysis?.viability !== undefined && analysis?.viability !== null
      ? analysis.viability
      : experiment.avg_viability ?? null;

  const getStatusBadgeClass = (st: string) => {
    switch (st) {
      case 'Completed':
        return 'bg-emerald-50 text-emerald-800 border-emerald-300';
      case 'In Progress':
        return 'bg-blue-50 text-blue-800 border-blue-300';
      case 'Draft':
        return 'bg-amber-50 text-amber-800 border-amber-300';
      case 'Archived':
        return 'bg-slate-100 text-slate-600 border-slate-300';
      default:
        return 'bg-blue-50 text-blue-800 border-blue-300';
    }
  };

  return (
    <div
      onClick={() => onSelectExperiment(experiment)}
      className="bg-white rounded-xl border border-[#d1e0d6] shadow-sm hover:shadow-md hover:border-[#2d5a3c] transition group cursor-pointer flex flex-col justify-between overflow-hidden"
    >
      {/* Top Banner & Header */}
      <div>
        <div className="p-4 border-b border-[#f0f4f1] bg-[#f9fbf9] group-hover:bg-[#f4f8f5] transition flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${getStatusBadgeClass(
                  status
                )}`}
              >
                {status}
              </span>

              {experiment.type === 'mtt' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] text-[10px] font-mono font-bold">
                  <FlaskConical className="w-3 h-3" /> MTT ASSAY
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] text-[10px] font-mono font-bold">
                  <Microscope className="w-3 h-3" /> MICROSCOPY
                </span>
              )}
            </div>

            <h3 className="text-sm font-bold text-[#1a3321] group-hover:text-[#2d5a3c] transition line-clamp-1">
              {experiment.title}
            </h3>
          </div>

          <button
            onClick={(e) => onDeleteExperiment(experiment.id, e)}
            className="text-[#8da494] hover:text-red-600 p-1 rounded hover:bg-red-50 transition shrink-0"
            title="Delete Experiment"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {/* Experiment Metadata Grid */}
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-[#1a3321]">
              <Dna className="w-3.5 h-3.5 text-[#2d5a3c] shrink-0" />
              <span className="text-[#8da494] font-mono text-[11px]">Cell Line:</span>
              <span className="font-semibold truncate">{cellLine}</span>
            </div>

            <div className="flex items-center gap-1.5 text-[#1a3321]">
              <Pill className="w-3.5 h-3.5 text-[#2d5a3c] shrink-0" />
              <span className="text-[#8da494] font-mono text-[11px]">Compound:</span>
              <span className="font-semibold truncate">{compound}</span>
            </div>

            <div className="flex items-center gap-1.5 text-[#1a3321]">
              <UserCheck className="w-3.5 h-3.5 text-[#2d5a3c] shrink-0" />
              <span className="text-[#8da494] font-mono text-[11px]">PI:</span>
              <span className="font-semibold truncate">{pi}</span>
            </div>

            <div className="flex items-center gap-1.5 text-[#1a3321]">
              <Layers className="w-3.5 h-3.5 text-[#2d5a3c] shrink-0" />
              <span className="text-[#8da494] font-mono text-[11px]">Setup:</span>
              <span className="font-semibold font-mono text-[11px]">{numConcs} concs × {numReps} reps</span>
            </div>
          </div>

          {/* Additional details bar (Images & Collaborators) */}
          <div className="flex items-center justify-between pt-2 border-t border-[#f0f4f1] text-[11px] text-[#8da494] font-mono">
            <div className="flex items-center gap-3">
              {numImages > 0 && (
                <span className="flex items-center gap-1 text-[#1a3321]">
                  <ImageIcon className="w-3 h-3 text-[#2d5a3c]" /> {numImages} Field Images
                </span>
              )}
              {onManageCollaborators && (
                <button
                  onClick={(e) => onManageCollaborators(experiment.id, e)}
                  className="flex items-center gap-1 text-[#2d5a3c] hover:underline"
                >
                  <Users className="w-3 h-3" /> {experiment.collaborators_count || 1} team
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 text-[#8da494]">
              <Calendar className="w-3 h-3" /> {new Date(experiment.updated_at).toLocaleDateString()}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Scientific Summary Box */}
      <div className="p-4 bg-[#f9fbf9] border-t border-[#d1e0d6] flex items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#8da494]">Quick Summary</div>
          {experiment.type === 'mtt' ? (
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-bold text-[#1a3321] font-mono">
                {ic50Val !== undefined && ic50Val !== null
                  ? `${ic50Val} ${dataObj?.concentrationUnit || experiment.concentration_unit || 'µM'}`
                  : dataObj?.ic50Result?.calculable === false
                  ? 'Not Calculable'
                  : 'Pending'}
              </span>
              <span className="text-[10px] font-mono text-[#8da494]">IC₅₀ 4-PL</span>
            </div>
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-bold text-[#1a3321] font-mono">
                {fluoViab !== null && fluoViab !== undefined ? `${fluoViab}%` : 'Pending'}
              </span>
              <span className="text-[10px] font-mono text-[#8da494]">Avg Viability</span>
            </div>
          )}
        </div>

        {/* Viability Sparkline */}
        <div className="flex items-center gap-2">
          <Sparkline data={sparklinePoints} width={75} height={20} color="#2d5a3c" />
          <div className="w-7 h-7 rounded-lg bg-[#0d1f13] text-white flex items-center justify-center group-hover:bg-[#2d5a3c] transition shadow-sm">
            <ChevronRight className="w-4 h-4 text-[#4ade80]" />
          </div>
        </div>
      </div>
    </div>
  );
};
