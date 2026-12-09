import React, { useState, useEffect } from 'react';
import { Experiment } from '../types/index.js';
import { NewExperimentModal } from './NewExperimentModal.tsx';
import { CollaboratorsModal } from '../shared/CollaboratorsModal.tsx';
import { Search, Plus, Trash2, Users, ArrowRight, Layers, Microscope, FlaskConical } from 'lucide-react';

export type AssayFilterTab = 'all' | 'mtt' | 'fluorescence';

interface ExperimentsListViewProps {
  token: string | null;
  onSelectExperiment: (exp: Experiment) => void;
  activeAssayTab?: AssayFilterTab;
  onAssayTabChange?: (tab: AssayFilterTab) => void;
}

export const ExperimentsListView: React.FC<ExperimentsListViewProps> = ({
  token,
  onSelectExperiment,
  activeAssayTab,
  onAssayTabChange,
}) => {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [internalAssayTab, setInternalAssayTab] = useState<AssayFilterTab>(activeAssayTab || 'all');
  const [modalLockedType, setModalLockedType] = useState<'mtt' | 'fluorescence' | null>(null);
  const [collabExpId, setCollabExpId] = useState<string | null>(null);
  const [collabList, setCollabList] = useState<any[]>([]);

  const assayTab: AssayFilterTab = activeAssayTab !== undefined ? activeAssayTab : internalAssayTab;

  const handleAssayTabSelect = (tab: AssayFilterTab) => {
    setInternalAssayTab(tab);
    if (onAssayTabChange) {
      onAssayTabChange(tab);
    }
  };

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
      console.error('Failed to load experiments log:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExperiments();
  }, [token]);

  const handleDelete = async (expId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this experiment and all associated analyses?')) return;
    try {
      const res = await fetch(`/api/experiments/${expId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        fetchExperiments();
      }
    } catch (err) {
      console.error('Failed to delete experiment:', err);
    }
  };

  const handleManageCollaborators = async (expId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCollabExpId(expId);
    try {
      const res = await fetch(`/api/experiments/${expId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setCollabList(data.collaborators || []);
      }
    } catch (e) {}
  };

  const allCount = experiments.length;
  const mttCount = experiments.filter((exp) => exp.type === 'mtt').length;
  const fluorescenceCount = experiments.filter((exp) => exp.type === 'fluorescence').length;

  const filtered = experiments.filter((exp) => {
    const matchesAssay = assayTab === 'all' || exp.type === assayTab;
    const matchesSearch =
      exp.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (exp.cell_line && exp.cell_line.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (exp.compound && exp.compound.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === 'all' || (exp.status || 'In Progress') === statusFilter;
    return matchesAssay && matchesSearch && matchesStatus;
  });

  const tabTotalCount =
    assayTab === 'mtt' ? mttCount : assayTab === 'fluorescence' ? fluorescenceCount : allCount;
  const hasSearchOrStatusFilter = searchTerm.trim() !== '' || statusFilter !== 'all';

  const assayTabs: { id: AssayFilterTab; label: string; count: number; icon: React.FC<{ className?: string }> }[] = [
    { id: 'all', label: 'All', count: allCount, icon: Layers },
    { id: 'mtt', label: 'MTT Assay', count: mttCount, icon: FlaskConical },
    { id: 'fluorescence', label: 'Fluorescence', count: fluorescenceCount, icon: Microscope },
  ];

  return (
    <div id="experiments-log-root" className="p-6 space-y-5 max-w-5xl mx-auto font-sans">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-mono uppercase tracking-wider font-bold">
            Laboratory Archives
          </span>
          <h1 className="text-xl font-bold text-slate-900 mt-1">Experiments Log</h1>
          <p className="text-xs text-slate-500 mt-1">
            Access, modify, and review scientific data and plate layouts for MTT viability and fluorescence assays.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(assayTab === 'all' || assayTab === 'mtt') && (
            <button
              type="button"
              id="btn-new-mtt-experiment"
              onClick={() => setModalLockedType('mtt')}
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-mono font-bold rounded-xl transition shadow-sm flex items-center gap-1.5 border border-emerald-800 cursor-pointer"
            >
              <FlaskConical className="w-4 h-4 text-emerald-200" />
              <span>+ New MTT Experiment</span>
            </button>
          )}

          {(assayTab === 'all' || assayTab === 'fluorescence') && (
            <button
              type="button"
              id="btn-new-fluorescence-experiment"
              onClick={() => setModalLockedType('fluorescence')}
              className="px-4 py-2.5 bg-teal-900 hover:bg-teal-950 text-white text-xs font-mono font-bold rounded-xl transition shadow-sm flex items-center gap-1.5 border border-teal-950 cursor-pointer"
            >
              <Microscope className="w-4 h-4 text-teal-300" />
              <span>+ New Fluorescence Experiment</span>
            </button>
          )}
        </div>
      </div>

      {/* Assay Section Tabs: All | MTT Assay | Fluorescence */}
      <div
        id="experiments-assay-tabs"
        className="flex flex-wrap items-center gap-2 border-b border-[#d1e0d6] pb-3"
      >
        {assayTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = assayTab === tab.id;
          const activeClasses =
            tab.id === 'mtt'
              ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm'
              : tab.id === 'fluorescence'
              ? 'bg-teal-900 text-white border-teal-950 shadow-sm'
              : 'bg-[#0d1f13] text-white border-[#1a3321] shadow-sm';
          const badgeClasses = isActive
            ? tab.id === 'mtt'
              ? 'bg-emerald-900/60 text-emerald-100 border-emerald-600'
              : tab.id === 'fluorescence'
              ? 'bg-teal-950/70 text-teal-200 border-teal-700'
              : 'bg-[#1a3321] text-[#4ade80] border-[#2d5a3c]'
            : 'bg-[#eef5f1] text-slate-600 border-[#d1e0d6]';

          return (
            <button
              key={tab.id}
              type="button"
              id={`assay-tab-${tab.id}`}
              onClick={() => handleAssayTabSelect(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 border cursor-pointer ${
                isActive
                  ? activeClasses
                  : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-[#f6faf7] border-slate-200'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-current' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${badgeClasses}`}>
                ({tab.count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter and Search controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by experiment title, cell line, or compound..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#f9fbf9] border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-700 text-slate-900 placeholder-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#eef5f1] p-1 rounded-lg border border-[#d1e0d6] text-xs font-mono max-w-full">
          <span className="text-[10px] text-[#8da494] px-2 font-bold uppercase">Status:</span>
          {['all', 'In Progress', 'Completed', 'Draft'].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-2.5 py-1 rounded text-[10px] font-bold transition uppercase cursor-pointer ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-sm border border-[#d1e0d6]'
                  : 'text-[#8da494] hover:text-[#1a3321]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Main Table list */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-16 text-center text-slate-400 font-mono text-xs">
            Loading Laboratory Experiments Log...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center text-slate-500 space-y-3">
            {assayTab === 'mtt' && !hasSearchOrStatusFilter ? (
              <>
                <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
                  <FlaskConical className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-slate-800">
                  No MTT experiments yet. Create your first one.
                </div>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Start a 96-well or 384-well colorimetric cell viability study with automated 4-PL IC50 curve fitting.
                </p>
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setModalLockedType('mtt')}
                    className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-mono font-bold rounded-xl transition shadow-sm inline-flex items-center gap-1.5 border border-emerald-800 cursor-pointer"
                  >
                    <FlaskConical className="w-4 h-4 text-emerald-200" />
                    <span>+ New MTT Experiment</span>
                  </button>
                </div>
              </>
            ) : assayTab === 'fluorescence' && !hasSearchOrStatusFilter ? (
              <>
                <div className="w-12 h-12 mx-auto rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-800">
                  <Microscope className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-slate-800">
                  No Fluorescence experiments yet. Create your first one.
                </div>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Upload live/dead fluorescence microscopy fields for automated multi-channel cell viability quantification.
                </p>
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setModalLockedType('fluorescence')}
                    className="px-4 py-2.5 bg-teal-900 hover:bg-teal-950 text-white text-xs font-mono font-bold rounded-xl transition shadow-sm inline-flex items-center gap-1.5 border border-teal-950 cursor-pointer"
                  >
                    <Microscope className="w-4 h-4 text-teal-300" />
                    <span>+ New Fluorescence Experiment</span>
                  </button>
                </div>
              </>
            ) : !hasSearchOrStatusFilter ? (
              <>
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#eef5f1] border border-[#d1e0d6] flex items-center justify-center text-[#1a3321]">
                  <Layers className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-slate-800">
                  No experiments yet. Create your first one.
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Choose an assay type below to launch your first MTT plate analysis or Fluorescence microscopy study.
                </p>
                <div className="pt-2 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setModalLockedType('mtt')}
                    className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-mono font-bold rounded-xl transition shadow-sm inline-flex items-center gap-1.5 border border-emerald-800 cursor-pointer"
                  >
                    <FlaskConical className="w-4 h-4 text-emerald-200" />
                    <span>+ New MTT Experiment</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalLockedType('fluorescence')}
                    className="px-4 py-2.5 bg-teal-900 hover:bg-teal-950 text-white text-xs font-mono font-bold rounded-xl transition shadow-sm inline-flex items-center gap-1.5 border border-teal-950 cursor-pointer"
                  >
                    <Microscope className="w-4 h-4 text-teal-300" />
                    <span>+ New Fluorescence Experiment</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <Layers className="w-10 h-10 mx-auto text-slate-300" />
                <div className="text-xs font-bold text-slate-800">No Experiments Found</div>
                <p className="text-[11px] text-slate-500">
                  {tabTotalCount === 0 && assayTab === 'mtt'
                    ? 'No MTT experiments yet. Create your first one.'
                    : tabTotalCount === 0 && assayTab === 'fluorescence'
                    ? 'No Fluorescence experiments yet. Create your first one.'
                    : 'Refine your search or status filter, or create a new experiment to begin.'}
                </p>
                <div className="pt-2 flex flex-wrap justify-center gap-2">
                  {(assayTab === 'all' || assayTab === 'mtt') && (
                    <button
                      type="button"
                      onClick={() => setModalLockedType('mtt')}
                      className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-mono font-bold rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FlaskConical className="w-3.5 h-3.5 text-emerald-200" />
                      <span>+ New MTT Experiment</span>
                    </button>
                  )}
                  {(assayTab === 'all' || assayTab === 'fluorescence') && (
                    <button
                      type="button"
                      onClick={() => setModalLockedType('fluorescence')}
                      className="px-3.5 py-2 bg-teal-900 hover:bg-teal-950 text-white text-[11px] font-mono font-bold rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Microscope className="w-3.5 h-3.5 text-teal-300" />
                      <span>+ New Fluorescence Experiment</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[10px] uppercase font-bold">
                <tr>
                  <th className="p-4">Experiment Title</th>
                  <th className="p-4">Assay</th>
                  <th className="p-4">Cell Line</th>
                  <th className="p-4">Compound</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Last Updated</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filtered.map((exp) => (
                  <tr
                    key={exp.id}
                    onClick={() => onSelectExperiment(exp)}
                    className="hover:bg-slate-50 cursor-pointer transition group"
                  >
                    <td className="p-4 font-bold text-slate-900">{exp.title}</td>
                    <td className="p-4">
                      {exp.type === 'fluorescence' ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border font-mono bg-teal-50 text-teal-800 border-teal-200">
                          Fluorescence
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border font-mono bg-emerald-50 text-emerald-800 border-emerald-200">
                          MTT
                        </span>
                      )}
                    </td>
                    <td className="p-4 font-mono text-slate-600">{exp.cell_line || 'HeLa'}</td>
                    <td className="p-4 font-mono text-slate-600">{exp.compound || 'Doxorubicin'}</td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold border uppercase tracking-wider font-mono ${
                          exp.status === 'Completed'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : exp.status === 'Draft'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        {exp.status || 'In Progress'}
                      </span>
                    </td>
                    <td className="p-4 font-mono text-slate-400">
                      {new Date(exp.updated_at).toLocaleDateString()}
                    </td>
                    <td className="p-4 text-right flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => handleManageCollaborators(exp.id, e)}
                        className="p-1.5 text-slate-400 hover:text-emerald-800 rounded-lg hover:bg-slate-100 transition"
                        title="Manage Collaborators"
                      >
                        <Users className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(exp.id, e)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-slate-100 transition"
                        title="Delete Experiment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition ml-2" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Experiment Modal (Locked to MTT or Fluorescence) */}
      <NewExperimentModal
        isOpen={modalLockedType !== null}
        lockedType={modalLockedType || undefined}
        onClose={() => setModalLockedType(null)}
        token={token}
        onCreateSuccess={(createdExp) => {
          onSelectExperiment(createdExp);
        }}
      />

      {/* Collaborators Modal */}
      {collabExpId && (
        <CollaboratorsModal
          experimentId={collabExpId}
          isOpen={!!collabExpId}
          onClose={() => setCollabExpId(null)}
          collaborators={collabList}
          onUpdate={() => fetchExperiments()}
        />
      )}
    </div>
  );
};
