import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { Sidebar, NavTab } from './shared/Sidebar';
import { ExperimentWorkspace, WorkspaceSection } from './experiment/ExperimentWorkspace';
import { SettingsView } from './settings/SettingsView';
import { ReportGenerator } from './reports/ReportGenerator';
import { Experiment } from './types/index.js';
import { DashboardView } from './dashboard/DashboardView';
import { ExperimentsListView, AssayFilterTab } from './dashboard/ExperimentsListView';
import { ReportsHubView } from './reports/ReportsHubView';

const MainLayout: React.FC = () => {
  const { user, isLoading, token } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [experimentsAssayTab, setExperimentsAssayTab] = useState<AssayFilterTab>('all');
  const [activeExperiment, setActiveExperiment] = useState<Experiment | null>(null);
  const [workspaceSection, setWorkspaceSection] = useState<WorkspaceSection>('overview');

  // State for public shared report route
  const [publicReportData, setPublicReportData] = useState<{ experiment: Experiment; analysis: any } | null>(null);
  const [publicLoading, setPublicLoading] = useState<boolean>(false);
  const [publicError, setPublicError] = useState<string | null>(null);

  const isReportPath = window.location.pathname.startsWith('/report/');
  const reportId = isReportPath ? window.location.pathname.split('/report/')[1] : null;

  useEffect(() => {
    if (!reportId) return;
    setPublicLoading(true);
    fetch(`/api/reports/share/${reportId}`)
      .then((res) => {
        if (!res.ok) {
          throw new Error('Shared report not found or has been revoked');
        }
        return res.json();
      })
      .then((data) => {
        setPublicReportData(data);
      })
      .catch((err) => {
        setPublicError(err.message);
      })
      .finally(() => {
        setPublicLoading(false);
      });
  }, [reportId]);

  // When user clicks an experiment card from the landing page
  const handleSelectExperiment = (exp: Experiment, section: WorkspaceSection = 'overview') => {
    setWorkspaceSection(section);
    setActiveExperiment(exp);
  };

  if (isReportPath) {
    if (publicLoading) {
      return (
        <div className="min-h-screen bg-[#0d1f13] flex items-center justify-center text-white font-mono text-sm">
          <div className="flex items-center gap-3">
            <div className="w-4 h-4 border-2 border-[#4ade80] border-t-transparent rounded-full animate-spin" />
            Loading Public Shared Scientific Report...
          </div>
        </div>
      );
    }

    if (publicError || !publicReportData) {
      return (
        <div className="min-h-screen bg-[#0d1f13] flex flex-col items-center justify-center text-white font-mono p-6 text-center">
          <div className="text-red-400 font-bold text-lg mb-2">Access Error</div>
          <div className="text-xs max-w-md text-slate-400">{publicError || 'Failed to load report.'}</div>
          <a
            href="/"
            className="mt-6 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition font-sans"
          >
            Go to Platform Login
          </a>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#eef5f1] text-slate-800 py-6">
        <ReportGenerator
          experiment={publicReportData.experiment}
          analysis={publicReportData.analysis}
          readOnly={true}
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0d1f13] flex items-center justify-center text-white font-mono text-sm">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 border-2 border-[#4ade80] border-t-transparent rounded-full animate-spin" />
          Initializing CellViz Pro Experiment Platform...
        </div>
      </div>
    );
  }

  if (!user || !token) {
    return <LoginPage />;
  }

  return (
    <div id="app-main-layout" className="min-h-screen bg-[#eef5f1] text-slate-800 flex flex-col md:flex-row font-sans overflow-x-hidden">
      {/* Hide global sidebar if an experiment workspace is active, so the workspace has full focus with its own sidebar header */}
      {!activeExperiment && (
        <Sidebar
          activeTab={activeTab}
          setActiveTab={(tab) => {
            setActiveTab(tab);
            setActiveExperiment(null);
          }}
          experimentsAssayTab={experimentsAssayTab}
          onSelectExperimentsAssay={(assay) => {
            setExperimentsAssayTab(assay);
            setActiveTab('experiments');
            setActiveExperiment(null);
          }}
        />
      )}

      <main className={`flex-1 min-w-0 ${activeExperiment ? 'h-screen overflow-hidden flex flex-col' : 'overflow-y-auto'}`}>
        {activeExperiment ? (
          <ExperimentWorkspace
            experiment={activeExperiment}
            onBackToExperiments={() => setActiveExperiment(null)}
            onUpdateExperiment={(updated) => setActiveExperiment(updated)}
            initialSection={workspaceSection}
          />
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <DashboardView
                token={token}
                onSelectExperiment={(exp) => handleSelectExperiment(exp, 'mtt-analysis')}
                onNavigateTab={(tab) => {
                  if (tab === 'experiments') {
                    setExperimentsAssayTab('all');
                  }
                  setActiveTab(tab);
                  setActiveExperiment(null);
                }}
              />
            )}

            {activeTab === 'experiments' && (
              <ExperimentsListView
                token={token}
                activeAssayTab={experimentsAssayTab}
                onAssayTabChange={setExperimentsAssayTab}
                onSelectExperiment={(exp) => handleSelectExperiment(exp, 'overview')}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsHubView
                token={token}
                onSelectReport={(exp) => handleSelectExperiment(exp, 'reports')}
              />
            )}

            {activeTab === 'settings' && <SettingsView />}
          </>
        )}
      </main>
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <MainLayout />
    </AuthProvider>
  );
}
