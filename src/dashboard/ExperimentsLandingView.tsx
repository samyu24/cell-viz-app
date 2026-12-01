import React, { useState, useEffect } from 'react';
import { Experiment, ExperimentStatus } from '../types/index.js';
import { useAuth } from '../auth/AuthContext';
import { Header } from '../shared/Header.tsx';
import { KpiCards } from '../shared/KpiCards.tsx';
import { ExperimentCard } from './ExperimentCard.tsx';
import { ExperimentList } from './ExperimentList.tsx';
import { CollaboratorsModal } from '../shared/CollaboratorsModal.tsx';
import {
  Plus,
  Filter,
  FlaskConical,
  Microscope,
  Layers,
  Grid,
  List,
  Search,
  Dna,
  Pill,
  UserCheck,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

interface ExperimentsLandingViewProps {
  type: 'mtt' | 'fluorescence';
  onSelectExperiment: (exp: Experiment) => void;
}

export const ExperimentsLandingView: React.FC<ExperimentsLandingViewProps> = ({
  type,
  onSelectExperiment,
}) => {
  const { token, user } = useAuth();
  const [experiments, setExperiments] = useState<(Experiment & { latestAnalysis?: any })[]>([]);
  const [stats, setStats] = useState({
    totalExperiments: 0,
    avgViabilityPercent: 82.5,
    flaggedResultsCount: 0,
    avgZFactor: 0.74,
    totalLiveCells: 0,
    totalDeadCells: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [collabExpId, setCollabExpId] = useState<string | null>(null);
  const [collabList, setCollabList] = useState<any[]>([]);

  // Comprehensive New Experiment Form State
  const [newTitle, setNewTitle] = useState<string>('');
  const [newCellLine, setNewCellLine] = useState<string>(type === 'mtt' ? 'HeLa' : 'U87-MG');
  const [newCompound, setNewCompound] = useState<string>(type === 'mtt' ? 'Doxorubicin' : 'Calcein-AM / PI');
  const [newPI, setNewPI] = useState<string>(user?.email ? user.email.split('@')[0] : 'S. Samyuktha');
  const [newStatus, setNewStatus] = useState<ExperimentStatus>('In Progress');
  const [newConcs, setNewConcs] = useState<number>(8);
  const [newReps, setNewReps] = useState<number>(3);
  const [newDesc, setNewDesc] = useState<string>('');
  const [isCreating, setIsCreating] = useState<boolean>(false);

  useEffect(() => {
    setNewCellLine(type === 'mtt' ? 'HeLa' : 'U87-MG');
    setNewCompound(type === 'mtt' ? 'Doxorubicin' : 'Calcein-AM / PI');
  }, [type]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const statsRes = await fetch(`/api/dashboard/stats?type=${type}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }

      const expRes = await fetch('/api/experiments', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (expRes.ok) {
        const expData = await expRes.json();
        setExperiments(expData.experiments || []);
      }
    } catch (err) {
      console.error('Failed to load experiments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [token, type]);

  const handleCreateExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    setIsCreating(true);
    try {
      const res = await fetch('/api/experiments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDesc.trim(),
          type: type,
          cell_line: newCellLine,
          compound: newCompound,
          principal_investigator: newPI,
          status: newStatus,
          num_concentrations: Number(newConcs),
          num_replicates: Number(newReps),
        }),
      });

      if (res.ok) {
        const createdExp = await res.json();
        setIsCreateModalOpen(false);
        setNewTitle('');
        setNewDesc('');
        fetchDashboardData();
        onSelectExperiment(createdExp);
      }
    } catch (err) {
      console.error('Failed to create experiment:', err);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteExperiment = async (expId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!confirm('Are you sure you want to delete this experiment and all associated analyses?')) return;
    try {
      const res = await fetch(`/api/experiments/${expId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        fetchDashboardData();
      }
    } catch (err) {
      console.error('Failed to delete experiment:', err);
    }
  };

  const handleManageCollaborators = async (expId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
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

  const filteredExperiments = experiments.filter((exp) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      exp.title.toLowerCase().includes(term) ||
      (exp.cell_line && exp.cell_line.toLowerCase().includes(term)) ||
      (exp.compound && exp.compound.toLowerCase().includes(term)) ||
      (exp.principal_investigator && exp.principal_investigator.toLowerCase().includes(term)) ||
      (exp.description && exp.description.toLowerCase().includes(term));

    const matchesType = exp.type === type;
    const matchesStatus = statusFilter === 'all' || (exp.status || 'In Progress') === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  return (
    <div id="experiments-landing-root" className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Header Section with Action Button */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-[#d1e0d6] shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-md bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] text-xs font-mono font-bold uppercase tracking-wider">
              {type === 'mtt' ? 'MTT Assay Hub' : 'Microscopy Hub'}
            </span>
            <span className="text-xs text-[#8da494] font-mono">
              {filteredExperiments.length} Active Experiment(s)
            </span>
          </div>
          <h1 className="text-2xl font-black text-[#1a3321] tracking-tight mt-1">
            {type === 'mtt' ? 'MTT Analysis Dashboard' : 'Fluorescence Microscopy Dashboard'}
          </h1>
          <p className="text-xs text-[#8da494] mt-0.5 max-w-2xl">
            {type === 'mtt'
              ? 'Select an MTT assay experiment to access its plate layouts, absorbance mappings, non-linear 4-PL curve fitting, and statistical quality suite.'
              : 'Select a fluorescence microscopy experiment to access multi-channel image processing, DAPI/Calcein/PI cell counting, and cytometry diagnostics.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="create-new-exp-btn"
            onClick={() => setIsCreateModalOpen(true)}
            className="px-5 py-2.5 bg-[#0d1f13] hover:bg-[#1a3321] text-white text-xs font-mono font-bold rounded-xl transition shadow-md flex items-center gap-2 border border-[#1a3321]"
          >
            <Plus className="w-4 h-4 text-[#4ade80]" />
            NEW EXPERIMENT
          </button>
        </div>
      </div>

      {/* Global KPI Stats */}
      <KpiCards type={type} stats={stats} />

      {/* Filter & View Bar */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-[#d1e0d6] shadow-sm">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#8da494]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search title, cell line, compound, PI..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#f9fbf9] border border-[#d1e0d6] rounded-lg focus:ring-2 focus:ring-[#2d5a3c] text-[#1a3321] placeholder-[#8da494]"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto font-mono text-xs">
          {/* Status Filter */}
          <div className="flex items-center gap-1 bg-[#eef5f1] p-1 rounded-lg border border-[#d1e0d6]">
            <span className="text-[10px] text-[#8da494] px-2 font-bold uppercase">Status:</span>
            {['all', 'In Progress', 'Completed', 'Draft'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded text-[10px] font-bold transition uppercase ${
                  statusFilter === st
                    ? 'bg-white text-[#1a3321] shadow-sm border border-[#d1e0d6]'
                    : 'text-[#8da494] hover:text-[#1a3321]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Toggle View Mode */}
          <div className="flex items-center bg-[#eef5f1] p-1 rounded-lg border border-[#d1e0d6]">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded transition ${
                viewMode === 'grid' ? 'bg-white text-[#2d5a3c] shadow-sm' : 'text-[#8da494]'
              }`}
              title="Grid Cards View"
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded transition ${
                viewMode === 'table' ? 'bg-white text-[#2d5a3c] shadow-sm' : 'text-[#8da494]'
              }`}
              title="Compact Table View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Experiments Display */}
      {loading ? (
        <div className="p-16 text-center text-[#8da494] bg-white rounded-2xl border border-[#d1e0d6] font-mono text-xs">
          Loading Laboratory Experiments...
        </div>
      ) : filteredExperiments.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-[#d1e0d6] text-center space-y-4">
          <FlaskConical className="w-12 h-12 text-[#8da494] mx-auto" />
          <h3 className="text-base font-bold text-[#1a3321]">No Experiments Found</h3>
          <p className="text-xs text-[#8da494] max-w-sm mx-auto">
            Create a new MTT assay or Fluorescence microscopy experiment to begin analyzing cell viability data.
          </p>
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="px-4 py-2 bg-[#0d1f13] hover:bg-[#1a3321] text-white text-xs font-mono font-bold rounded-lg transition inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4 text-[#4ade80]" /> Create First Experiment
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredExperiments.map((exp) => (
            <ExperimentCard
              key={exp.id}
              experiment={exp}
              onSelectExperiment={onSelectExperiment}
              onDeleteExperiment={handleDeleteExperiment}
              onManageCollaborators={handleManageCollaborators}
            />
          ))}
        </div>
      ) : (
        <ExperimentList
          experiments={filteredExperiments}
          onSelectExperiment={onSelectExperiment}
          onDeleteExperiment={(id) => handleDeleteExperiment(id)}
          onManageCollaborators={(id) => handleManageCollaborators(id)}
        />
      )}

      {/* Comprehensive New Experiment Creation Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#d1e0d6] shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#f0f4f1] pb-3">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-5 h-5 text-[#2d5a3c]" />
                <h3 className="text-base font-bold text-[#1a3321]">
                  Initialize New CellViability Experiment
                </h3>
              </div>
              <span className="text-xs font-mono font-bold text-[#2d5a3c] bg-[#eef5f1] border border-[#d1e0d6] px-2 py-0.5 rounded">
                LAB MODULE
              </span>
            </div>

            <form onSubmit={handleCreateExperiment} className="space-y-4">

              {/* Title */}
              <div>
                <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#8da494] mb-1">
                  Experiment Title *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={
                    type === 'mtt'
                      ? 'e.g., Doxorubicin IC50 Viability Assay (HeLa Line)'
                      : 'e.g., Live/Dead Calcein/PI Cytometry (U87 Line)'
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#d1e0d6] text-sm focus:ring-2 focus:ring-[#2d5a3c] text-[#1a3321]"
                />
              </div>

              {/* Cell Line & Compound */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#8da494] mb-1">
                    Cell Line / Specimen
                  </label>
                  <input
                    type="text"
                    value={newCellLine}
                    onChange={(e) => setNewCellLine(e.target.value)}
                    placeholder="e.g., HeLa, U87-MG, A549"
                    className="w-full px-3 py-2 rounded-lg border border-[#d1e0d6] text-xs focus:ring-2 focus:ring-[#2d5a3c] text-[#1a3321]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#8da494] mb-1">
                    Compound / Drug Name
                  </label>
                  <input
                    type="text"
                    value={newCompound}
                    onChange={(e) => setNewCompound(e.target.value)}
                    placeholder="e.g., Doxorubicin, Cisplatin"
                    className="w-full px-3 py-2 rounded-lg border border-[#d1e0d6] text-xs focus:ring-2 focus:ring-[#2d5a3c] text-[#1a3321]"
                  />
                </div>
              </div>

              {/* PI & Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#8da494] mb-1">
                    Principal Investigator (PI)
                  </label>
                  <input
                    type="text"
                    value={newPI}
                    onChange={(e) => setNewPI(e.target.value)}
                    placeholder="e.g., S. Samyuktha"
                    className="w-full px-3 py-2 rounded-lg border border-[#d1e0d6] text-xs focus:ring-2 focus:ring-[#2d5a3c] text-[#1a3321]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#8da494] mb-1">
                    Experiment Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as ExperimentStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-[#d1e0d6] text-xs focus:ring-2 focus:ring-[#2d5a3c] text-[#1a3321]"
                  >
                    <option value="Draft">Draft</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>
              </div>

              {/* Concentrations & Replicates */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#8da494] mb-1">
                    Concentration Points
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={24}
                    value={newConcs}
                    onChange={(e) => setNewConcs(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-[#d1e0d6] text-xs focus:ring-2 focus:ring-[#2d5a3c] text-[#1a3321]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#8da494] mb-1">
                    Replicates Per Dose
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={newReps}
                    onChange={(e) => setNewReps(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-[#d1e0d6] text-xs focus:ring-2 focus:ring-[#2d5a3c] text-[#1a3321]"
                  />
                </div>
              </div>

              {/* Description / Notes */}
              <div>
                <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#8da494] mb-1">
                  Study Protocol / Description
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Incubation time (e.g., 48h), cell seeding density, assay details..."
                  className="w-full px-3 py-2 rounded-lg border border-[#d1e0d6] text-xs focus:ring-2 focus:ring-[#2d5a3c] text-[#1a3321]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#f0f4f1]">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#8da494] hover:bg-[#eef5f1] rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-5 py-2.5 bg-[#0d1f13] hover:bg-[#1a3321] text-white text-xs font-mono font-bold rounded-lg transition shadow-md flex items-center gap-2 border border-[#1a3321]"
                >
                  {isCreating ? 'Initializing...' : 'OPEN EXPERIMENT WORKSPACE'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Collaborators Modal */}
      {collabExpId && (
        <CollaboratorsModal
          experimentId={collabExpId}
          isOpen={!!collabExpId}
          onClose={() => setCollabExpId(null)}
          collaborators={collabList}
          onUpdate={() => handleManageCollaborators(collabExpId)}
        />
      )}
    </div>
  );
};
