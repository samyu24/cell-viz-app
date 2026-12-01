import React, { useState, useEffect } from 'react';
import { Experiment } from '../types/index.js';
import { NewExperimentModal } from './NewExperimentModal.tsx';
import { FlaskConical, Plus, CheckCircle2, FileText, ClipboardList, Clock, ArrowRight } from 'lucide-react';

interface DashboardViewProps {
  token: string | null;
  onSelectExperiment: (exp: Experiment) => void;
  onNavigateTab: (tab: 'dashboard' | 'experiments' | 'reports' | 'settings') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  token,
  onSelectExperiment,
  onNavigateTab,
}) => {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  const fetchExperiments = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/experiments', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setExperiments(data.experiments || []);
      }
    } catch (e) {
      console.error('Failed to load dashboard experiments:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExperiments();
  }, [token]);

  // Statistics
  const total = experiments.length;
  const completed = experiments.filter(e => e.status === 'Completed').length;
  const draft = experiments.filter(e => e.status === 'Draft' || e.status === 'In Progress' || !e.status).length;
  const recent = experiments.slice(0, 4);

  return (
    <div id="research-dashboard-root" className="p-6 space-y-6 max-w-5xl mx-auto font-sans">
      
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-mono uppercase tracking-wider font-bold">
            CellViz Pro Dashboard
          </span>
          <h1 className="text-xl font-bold text-slate-900 mt-1">Research Overview</h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage your cell viability assays, microscopy cytometry runs, and publishable scientific reports.
          </p>
        </div>

        <div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-5 py-2.5 bg-[#0d1f13] hover:bg-[#1a3321] text-white text-xs font-mono font-bold rounded-xl transition shadow-md flex items-center gap-2 border border-[#1a3321]"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            NEW EXPERIMENT
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Card */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">
              Total Experiments
            </div>
            <div className="text-3xl font-bold text-slate-900 mt-1 font-mono">{total}</div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-50 text-slate-600 flex items-center justify-center border border-slate-100">
            <ClipboardList className="w-5 h-5" />
          </div>
        </div>

        {/* Completed Card */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">
              Completed Experiments
            </div>
            <div className="text-3xl font-bold text-emerald-800 mt-1 font-mono">{completed}</div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* Draft/In Progress Card */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">
              Draft / In Progress
            </div>
            <div className="text-3xl font-bold text-blue-800 mt-1 font-mono">{draft}</div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-100">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Panel split: Recent Experiments list */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-emerald-800" /> Recent Laboratory Experiments
          </h2>
          <button
            onClick={() => onNavigateTab('experiments')}
            className="text-xs text-emerald-800 font-bold hover:underline flex items-center gap-1"
          >
            View All Experiments <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400 font-mono text-xs">
            Loading Laboratory Logs...
          </div>
        ) : recent.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <p className="text-xs">No active experiments found in database.</p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2 bg-[#0d1f13] hover:bg-[#1a3321] text-white text-xs font-mono font-bold rounded-lg transition inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4 text-emerald-400" /> Create First Experiment
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recent.map((exp) => (
              <div
                key={exp.id}
                onClick={() => onSelectExperiment(exp)}
                className="py-3.5 flex items-center justify-between hover:bg-slate-50 px-3 -mx-3 rounded-xl cursor-pointer transition"
              >
                <div className="space-y-1">
                  <div className="font-bold text-slate-900 text-xs sm:text-sm">{exp.title}</div>
                  <div className="text-[10px] text-slate-400 font-mono flex flex-wrap gap-2">
                    <span>Cell Line: {exp.cell_line || 'HeLa'}</span>
                    <span>•</span>
                    <span>Compound: {exp.compound || 'Doxorubicin'}</span>
                    <span>•</span>
                    <span>Updated: {new Date(exp.updated_at).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      exp.status === 'Completed'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : exp.status === 'Draft'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-blue-50 text-blue-800 border-blue-200'
                    }`}
                  >
                    {exp.status || 'In Progress'}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-300" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* New Experiment Modal */}
      <NewExperimentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        token={token}
        onCreateSuccess={(createdExp) => {
          // Immediately enter the workspace of the newly created experiment
          onSelectExperiment(createdExp);
        }}
      />
    </div>
  );
};
