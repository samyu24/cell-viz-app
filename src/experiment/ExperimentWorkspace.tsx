import React, { useState, useEffect } from 'react';
import { Experiment, ExperimentStatus } from '../types/index.js';
import { useAuth } from '../auth/AuthContext';
import { OverviewSection } from './sections/OverviewSection.tsx';
import { ExperimentInfoSection } from './sections/ExperimentInfoSection.tsx';
import { PlateLayoutSection } from './sections/PlateLayoutSection.tsx';
import { FilesAttachmentsSection } from './sections/FilesAttachmentsSection.tsx';
import { ExperimentActivityLog } from './sections/ExperimentActivityLog.tsx';
import { MttAnalysisView } from '../mtt/MttAnalysisView.tsx';
import { FluorescenceView } from '../fluorescence/FluorescenceView.tsx';
import { ReportGenerator } from '../reports/ReportGenerator.tsx';
import { StatisticalResults } from '../mtt/StatisticalResults.tsx';
import { DoseResponseCurve } from '../mtt/DoseResponseCurve.tsx';
import { ViabilityPieChart } from '../fluorescence/ViabilityPieChart.tsx';
import { ViabilityGauge } from '../fluorescence/ViabilityGauge.tsx';
import { ChannelIntensityChart } from '../fluorescence/ChannelIntensityChart.tsx';
import { BatchTrendChart } from '../fluorescence/BatchTrendChart.tsx';
import {
  ArrowLeft,
  LayoutDashboard,
  FileText,
  Grid,
  FileSpreadsheet,
  TrendingUp,
  Microscope,
  Calculator,
  BarChart3,
  FileCode,
  HardDrive,
  History,
  Save,
  Check,
  Dna,
  Pill,
  Clock,
  Sparkles,
  FlaskConical,
  Download,
} from 'lucide-react';

interface ExperimentWorkspaceProps {
  experiment: Experiment;
  onBackToExperiments: () => void;
  onUpdateExperiment: (exp: Experiment) => void;
  initialSection?: WorkspaceSection;
}

export type WorkspaceSection =
  | 'overview'
  | 'mtt-analysis'
  | 'fluorescence'
  | 'reports';

export const ExperimentWorkspace: React.FC<ExperimentWorkspaceProps> = ({
  experiment,
  onBackToExperiments,
  onUpdateExperiment,
  initialSection,
}) => {
  const { token } = useAuth();
  const [activeSection, setActiveSection] = useState<WorkspaceSection>(initialSection || 'overview');
  const [analysisData, setAnalysisData] = useState<any | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState<boolean>(true);
  const [lastSavedTime, setLastSavedTime] = useState<string>(
    new Date(experiment.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );
  const [savingStatus, setSavingStatus] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  const [overviewSubTab, setOverviewSubTab] = useState<'summary' | 'metadata' | 'plate-layout' | 'activity'>('summary');

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection, experiment.id]);

  // Fetch the active analysis data for this experiment context
  const fetchAnalysis = async () => {
    setLoadingAnalysis(true);
    try {
      const res = await fetch(`/api/experiments/${experiment.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAnalysisData(data.latestAnalysis || null);
      }
    } catch (e) {
      console.error('Failed to load experiment analysis:', e);
    } finally {
      setLoadingAnalysis(false);
    }
  };

  useEffect(() => {
    fetchAnalysis();
  }, [experiment.id, token]);

  const handleStatusChange = async (newStatus: ExperimentStatus) => {
    const updated = { ...experiment, status: newStatus, updated_at: new Date().toISOString() };
    onUpdateExperiment(updated);
    try {
      await fetch(`/api/experiments/${experiment.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
    } catch (e) {}
  };

  const handleQuickSave = () => {
    setSavingStatus(true);
    setTimeout(() => {
      setSavingStatus(false);
      setSaveSuccess(true);
      setLastSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      setTimeout(() => setSaveSuccess(false), 2500);
    }, 600);
  };

  // Nav menu items definition - dynamically filtered by type
  const navItems: { key: WorkspaceSection; label: string; icon: React.ReactNode; badge?: string }[] = [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    ...(experiment.type === 'mtt'
      ? [{ key: 'mtt-analysis' as WorkspaceSection, label: 'MTT Analysis', icon: <FlaskConical className="w-4 h-4" /> }]
      : [{ key: 'fluorescence' as WorkspaceSection, label: 'Fluorescence Analysis', icon: <Microscope className="w-4 h-4" /> }]
    ),
    { key: 'reports', label: 'Report', icon: <FileText className="w-4 h-4" /> },
  ];

  const cellLine = experiment.cell_line || (experiment.type === 'mtt' ? 'HeLa' : 'U87-MG');
  const compound = experiment.compound || (experiment.type === 'mtt' ? 'Doxorubicin' : 'Calcein-AM / PI');
  const status = experiment.status || 'In Progress';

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

  // Extracted data for statistics and graphs views
  const dataObj = analysisData?.data_json
    ? typeof analysisData.data_json === 'string'
      ? JSON.parse(analysisData.data_json)
      : analysisData.data_json
    : null;

  return (
    <div id="experiment-workspace-root" className="h-screen bg-[#eef5f1] flex flex-col font-sans overflow-hidden">
      {/* Sticky Top Laboratory Experiment Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#d1e0d6] shadow-sm px-6 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Left: Back Button & Title Metadata */}
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToExperiments}
            className="p-2 bg-[#f9fbf9] hover:bg-[#eef5f1] text-[#1a3321] border border-[#d1e0d6] rounded-xl transition flex items-center gap-1 text-xs font-mono font-bold"
            title="Return to Experiments List"
          >
            <ArrowLeft className="w-4 h-4 text-[#2d5a3c]" />
            <span className="hidden sm:inline">EXPERIMENTS</span>
          </button>

          <div className="h-7 w-[1px] bg-[#d1e0d6] hidden sm:block" />

          <div className="space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] flex items-center gap-1">
                {experiment.type === 'mtt' ? <FlaskConical className="w-3 h-3 text-[#2d5a3c]" /> : <Microscope className="w-3 h-3 text-[#2d5a3c]" />}
                {experiment.type === 'mtt' ? 'MTT ASSAY' : 'MICROSCOPY'}
              </span>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200 text-[10px] font-mono font-semibold">
                <Dna className="w-3 h-3 text-[#2d5a3c]" /> {cellLine}
              </span>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200 text-[10px] font-mono font-semibold">
                <Pill className="w-3 h-3 text-[#2d5a3c]" /> {compound}
              </span>
            </div>

            <h1 className="text-base font-bold text-[#1a3321] tracking-tight line-clamp-1">
              {experiment.title}
            </h1>
          </div>
        </div>

        {/* Right: Status Dropdown, Date, Quick Save */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-bold text-[#8da494] uppercase hidden sm:inline">
              STATUS:
            </span>
            <select
              value={status}
              onChange={(e) => handleStatusChange(e.target.value as ExperimentStatus)}
              className={`px-3 py-1 rounded text-xs font-mono font-bold border transition cursor-pointer ${getStatusBadgeClass(
                status
              )}`}
            >
              <option value="Draft">Draft</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Archived">Archived</option>
            </select>
          </div>

          <div className="text-[11px] font-mono text-[#8da494] hidden lg:block border-l border-[#d1e0d6] pl-3">
            <div>Created: {new Date(experiment.created_at).toLocaleDateString()}</div>
            <div className="text-[10px]">Last Saved: {lastSavedTime}</div>
          </div>

          <button
            onClick={handleQuickSave}
            disabled={savingStatus}
            className="px-3.5 py-1.5 bg-[#0d1f13] hover:bg-[#1a3321] text-white text-xs font-mono font-bold rounded-lg transition shadow-sm flex items-center gap-1.5 border border-[#1a3321]"
          >
            {saveSuccess ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#4ade80]" /> SAVED
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5 text-[#4ade80]" /> {savingStatus ? 'SAVING...' : 'SAVE'}
              </>
            )}
          </button>

          <button
            onClick={() => setActiveSection('reports')}
            className="px-3.5 py-1.5 bg-white hover:bg-[#f9fbf9] text-[#1a3321] text-xs font-mono font-bold rounded-lg border border-[#d1e0d6] transition flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-[#2d5a3c]" /> REPORT
          </button>
        </div>
      </header>

      {/* Main Workspace Body with Left-Side Navigation */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Left-Side Navigation Sidebar */}
        <aside className="w-full md:w-64 bg-white border-r border-[#d1e0d6] p-3 space-y-1 overflow-y-auto shrink-0">
          <div className="px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider text-[#8da494] border-b border-[#f0f4f1] mb-1">
            Experiment Workspace Modules
          </div>

          {navItems.map((item) => {
            const isActive = activeSection === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveSection(item.key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                  isActive
                    ? 'bg-[#0d1f13] text-white font-mono shadow-sm'
                    : 'text-[#1a3321] hover:bg-[#f4f8f5] hover:text-[#2d5a3c]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={isActive ? 'text-[#4ade80]' : 'text-[#2d5a3c]'}>{item.icon}</span>
                  <span>{item.label}</span>
                </div>

                {item.badge && (
                  <span
                    className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                      isActive ? 'bg-[#2d5a3c] text-white' : 'bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Right Content Area */}
        <main className="flex-1 overflow-y-auto p-6">
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap border-b border-slate-200 gap-x-6 gap-y-2 text-xs font-bold font-mono text-[#8da494] pb-1 no-print">
                {[
                  { id: 'summary', label: 'SUMMARY' },
                  { id: 'metadata', label: 'METADATA SHEET' },
                  { id: 'plate-layout', label: 'PLATE LAYOUT' },
                  { id: 'activity', label: 'AUDIT TRAIL' }
                ].map(sub => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setOverviewSubTab(sub.id as any)}
                    className={`pb-2 border-b-2 transition ${
                      overviewSubTab === sub.id
                        ? 'border-emerald-800 text-emerald-800 font-bold'
                        : 'border-transparent hover:text-slate-600'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {overviewSubTab === 'summary' && (
                <OverviewSection
                  experiment={experiment}
                  analysis={analysisData}
                  onNavigateTab={(k) => {
                    if (k === 'plate-layout') {
                      setOverviewSubTab('plate-layout');
                    } else if (k === 'info') {
                      setOverviewSubTab('metadata');
                    } else if (k === 'files') {
                      setOverviewSubTab('metadata');
                    } else if (k === 'activity') {
                      setOverviewSubTab('activity');
                    } else {
                      setActiveSection(k as WorkspaceSection);
                    }
                  }}
                />
              )}

              {overviewSubTab === 'metadata' && (
                <ExperimentInfoSection
                  experiment={experiment}
                  onUpdateExperiment={(updated) => onUpdateExperiment(updated)}
                />
              )}

              {overviewSubTab === 'plate-layout' && (
                <PlateLayoutSection experiment={experiment} analysis={analysisData} />
              )}

              {overviewSubTab === 'activity' && (
                <ExperimentActivityLog experiment={experiment} />
              )}
            </div>
          )}

          {activeSection === 'mtt-analysis' && (
            <MttAnalysisView
              experiment={experiment}
              initialAnalysis={analysisData}
              onAnalysisSaved={fetchAnalysis}
              onBack={onBackToExperiments}
            />
          )}

          {activeSection === 'fluorescence' && (
            <FluorescenceView
              experiment={experiment}
              initialAnalysis={analysisData}
              onAnalysisSaved={fetchAnalysis}
              onBack={onBackToExperiments}
            />
          )}

          {activeSection === 'reports' && (
            <ReportGenerator
              experiment={experiment}
              analysis={analysisData}
              onBack={() => setActiveSection('overview')}
            />
          )}
        </main>
      </div>
    </div>
  );
};
