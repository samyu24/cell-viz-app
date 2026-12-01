import React from 'react';
import { Experiment } from '../types/index.js';
import { FlaskConical, Microscope, Users, ArrowRight, Trash2, Calendar, FileText } from 'lucide-react';
import { Sparkline } from '../shared/Sparkline.tsx';

interface ExperimentListProps {
  experiments: (Experiment & { latestAnalysis?: any })[];
  onSelectExperiment: (exp: Experiment) => void;
  onDeleteExperiment: (expId: string) => void;
  onManageCollaborators: (expId: string) => void;
}

export const ExperimentList: React.FC<ExperimentListProps> = ({
  experiments,
  onSelectExperiment,
  onDeleteExperiment,
  onManageCollaborators,
}) => {
  if (experiments.length === 0) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
        <FlaskConical className="w-12 h-12 text-slate-300 mx-auto" />
        <h3 className="text-base font-bold text-slate-800">No Experiments Found</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          Create a new MTT Assay or Fluorescence Microscopy experiment to start analyzing cell viability data.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-[#d1e0d6] shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#f9fbf9] border-b border-[#d1e0d6] text-[#8da494] uppercase tracking-wider font-mono text-[10px] font-bold">
            <tr>
              <th className="px-5 py-3.5">Experiment Title</th>
              <th className="px-4 py-3.5">Type</th>
              <th className="px-4 py-3.5">Key Metric / IC₅₀</th>
              <th className="px-4 py-3.5">Viability Profile</th>
              <th className="px-4 py-3.5">Owner / Team</th>
              <th className="px-4 py-3.5">Updated</th>
              <th className="px-4 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0f4f1]">
            {experiments.map((exp) => {
              const analysis = exp.latestAnalysis;
              const dataObj = analysis?.data_json
                ? typeof analysis.data_json === 'string'
                  ? JSON.parse(analysis.data_json)
                  : analysis.data_json
                : null;

              // Extract sparkline points for quick scanning
              let sparklinePoints: number[] = [100, 95, 80, 50, 20, 5];
              if (exp.type === 'mtt' && dataObj?.stats?.groupStats) {
                sparklinePoints = dataObj.stats.groupStats.map((g: any) => g.meanViability);
              }

              const ic50Val = dataObj?.ic50Result?.ic50;
              const fluoViab = dataObj?.summary?.avgViabilityPercent;

              return (
                <tr key={exp.id} className="hover:bg-[#f4f8f5] transition group">
                  <td className="px-5 py-4 font-medium text-[#1a3321] max-w-xs">
                    <div className="font-bold text-sm hover:text-[#2d5a3c] cursor-pointer flex items-center gap-2" onClick={() => onSelectExperiment(exp)}>
                      {exp.title}
                    </div>
                    {exp.description && (
                      <p className="text-[#8da494] text-[11px] truncate mt-0.5">{exp.description}</p>
                    )}
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    {exp.type === 'mtt' ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] text-[10px] font-mono font-bold">
                        <FlaskConical className="w-3.5 h-3.5 text-[#2d5a3c]" /> MTT ASSAY
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] text-[10px] font-mono font-bold">
                        <Microscope className="w-3.5 h-3.5 text-[#2d5a3c]" /> MICROSCOPY
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-4 font-mono whitespace-nowrap">
                    {exp.type === 'mtt' ? (
                      <div>
                        <div className="font-bold text-[#1a3321]">
                          {ic50Val ? `${ic50Val} µM` : 'Pending'}
                        </div>
                        <div className="text-[10px] text-[#8da494]">IC₅₀ 4-PL Fit</div>
                      </div>
                    ) : (
                      <div>
                        <div className="font-bold text-[#1a3321]">
                          {fluoViab !== undefined ? `${fluoViab}%` : 'Pending'}
                        </div>
                        <div className="text-[10px] text-[#8da494]">Avg Viability</div>
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    <Sparkline data={sparklinePoints} width={90} height={22} color="#2d5a3c" />
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap text-[#1a3321]">
                    <div className="font-mono text-[11px] font-semibold">{exp.owner_email?.split('@')[0]}</div>
                    <button
                      onClick={() => onManageCollaborators(exp.id)}
                      className="inline-flex items-center gap-1 text-[10px] text-[#2d5a3c] hover:underline font-mono font-semibold mt-0.5"
                    >
                      <Users className="w-3 h-3" /> {exp.collaborators_count || 0} collaborators
                    </button>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap text-[#8da494] font-mono text-[11px]">
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-[#8da494]" />
                      {new Date(exp.updated_at).toLocaleDateString()}
                    </div>
                  </td>

                  <td className="px-4 py-4 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => onSelectExperiment(exp)}
                        className="px-3 py-1.5 bg-[#0d1f13] hover:bg-[#1a3321] text-white rounded text-xs font-mono font-semibold flex items-center gap-1 transition shadow-sm border border-[#1a3321]"
                      >
                        ANALYZE <ArrowRight className="w-3 h-3 text-[#4ade80]" />
                      </button>
                      <button
                        onClick={() => onDeleteExperiment(exp.id)}
                        className="p-1.5 text-[#8da494] hover:text-red-600 rounded hover:bg-red-50 transition"
                        title="Delete Experiment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
