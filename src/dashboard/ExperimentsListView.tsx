import React, { useState, useEffect } from 'react';
import { Experiment, ExperimentStatus } from '../types/index.js';
import { NewExperimentModal } from './NewExperimentModal.tsx';
import { CollaboratorsModal } from '../shared/CollaboratorsModal.tsx';
import { Search, Plus, Trash2, Users, FileText, ArrowRight, Layers, Microscope, FlaskConical } from 'lucide-react';

interface ExperimentsListViewProps {
  token: string | null;
  onSelectExperiment: (exp: Experiment) => void;
}

export const ExperimentsListView: React.FC<ExperimentsListViewProps> = ({
  token,
  onSelectExperiment,
}) => {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [collabExpId, setCollabExpId] = useState<string | null>(null);
  const [collabList, setCollabList] = useState<any[]>([]);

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

  const filtered = experiments.filter(exp => {
    const matchesSearch =
      exp.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (exp.cell_line && exp.cell_line.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (exp.compound && exp.compound.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesStatus = statusFilter === 'all' || (exp.status || 'In Progress') === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div id="experiments-log-root" className="p-6 space-y-6 max-w-5xl mx-auto font-sans">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-mono uppercase tracking-wider font-bold">
            Laboratory Archives
          </span>
          <h1 className="text-xl font-bold text-slate-900 mt-1">Experiments Log</h1>
          <p className="text-xs text-slate-500 mt-1">
            Access, modify, and review scientific data and plate layouts for all active and historical experiments.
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
          {['all', 'In Progress', 'Completed', 'Draft'].map(status => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-2.5 py-1 rounded text-[10px] font-bold transition uppercase ${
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
          <div className="p-16 text-center text-slate-400 space-y-2">
            <Layers className="w-10 h-10 mx-auto text-slate-300" />
            <div className="text-xs font-bold text-slate-800">No Experiments Found</div>
            <p className="text-[11px]">Refine your search or create a new experiment to begin.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[10px] uppercase font-bold">
                <tr>
                  <th className="p-4">Experiment Title</th>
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

      {/* New Experiment Modal */}
      <NewExperimentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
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
