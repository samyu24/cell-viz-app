import React from 'react';
import {
  LayoutDashboard,
  Grid,
  Microscope,
  FileBarChart2,
  Settings,
  Shield,
  FlaskConical,
  LogOut,
  HelpCircle,
  Activity,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { AssayFilterTab } from '../dashboard/ExperimentsListView';

export type NavTab = 'dashboard' | 'experiments' | 'reports' | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  experimentsAssayTab?: AssayFilterTab;
  onSelectExperimentsAssay?: (assay: AssayFilterTab) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  experimentsAssayTab = 'all',
  onSelectExperimentsAssay,
}) => {
  const { user, logout } = useAuth();

  const navItems = [
    { id: 'dashboard' as NavTab, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'experiments' as NavTab, label: 'Experiments', icon: FlaskConical },
    { id: 'reports' as NavTab, label: 'Reports', icon: FileBarChart2 },
    { id: 'settings' as NavTab, label: 'Settings & Security', icon: Settings },
  ];

  return (
    <aside
      id="sidebar-navigation"
      className="w-full md:w-64 bg-[#0d1f13] text-[#eef5f1] flex flex-col justify-between shrink-0 border-b md:border-b-0 md:border-r border-[#1a3321] select-none md:h-screen md:sticky md:top-0"
    >
      <div>
        {/* Brand Header */}
        <div className="p-6 border-b border-[#1a3321]">
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#4ade80] inline-block animate-pulse"></span>
            CellViz <span className="text-[#4ade80]">Pro</span>
          </h1>
          <p className="text-[10px] text-[#8da494] uppercase tracking-widest mt-1 font-mono">
            ANALYSIS PLATFORM V2.4
          </p>
        </div>

        {/* User Role Badge */}
        <div className="px-6 py-3.5 border-b border-[#1a3321] bg-[#0a180e]">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-semibold text-white truncate max-w-[120px]">
              {user?.name || user?.email}
            </span>
            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-[#1a3321] border border-[#2d5a3c] text-[#4ade80] uppercase tracking-wider">
              {user?.role}
            </span>
          </div>
          <div className="text-[10px] text-[#8da494] truncate font-mono">{user?.email}</div>
        </div>

        {/* Navigation Section */}
        <nav className="p-4 space-y-1">
          <div className="px-3 py-1.5 text-[10px] font-bold text-[#4ade80] uppercase tracking-wider opacity-70 mb-1 font-mono">
            Core Modules
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <div key={item.id} className="space-y-1">
                <button
                  id={`nav-tab-${item.id}`}
                  onClick={() => {
                    if (item.id === 'experiments' && onSelectExperimentsAssay) {
                      onSelectExperimentsAssay('all');
                    }
                    setActiveTab(item.id);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    isActive
                      ? 'bg-[#1a3321] text-[#4ade80] border-l-4 border-[#4ade80] shadow-sm'
                      : 'text-[#8da494] hover:text-[#eef5f1] hover:bg-[#14281a]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[#4ade80]' : 'text-[#8da494]'}`} />
                  <span>{item.label}</span>
                </button>

                {item.id === 'experiments' && (
                  <div className="ml-5 pl-3 border-l border-[#1a3321] space-y-0.5 py-0.5">
                    <button
                      type="button"
                      id="nav-subtab-mtt"
                      onClick={() => {
                        onSelectExperimentsAssay?.('mtt');
                        setActiveTab('experiments');
                      }}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
                        activeTab === 'experiments' && experimentsAssayTab === 'mtt'
                          ? 'bg-[#14281a] text-[#4ade80] font-semibold'
                          : 'text-[#8da494] hover:text-[#eef5f1] hover:bg-[#14281a]/60'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] shrink-0" />
                      <span>MTT Assays</span>
                    </button>

                    <button
                      type="button"
                      id="nav-subtab-fluorescence"
                      onClick={() => {
                        onSelectExperimentsAssay?.('fluorescence');
                        setActiveTab('experiments');
                      }}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
                        activeTab === 'experiments' && experimentsAssayTab === 'fluorescence'
                          ? 'bg-[#14281a] text-[#5eead4] font-semibold'
                          : 'text-[#8da494] hover:text-[#eef5f1] hover:bg-[#14281a]/60'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#2dd4bf] shrink-0" />
                      <span>Fluorescence</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Footer Info & Sign Out */}
      <div className="p-4 bg-[#0a180e] border-t border-[#1a3321] space-y-3 mt-auto">
        <div className="bg-[#14281a] border border-[#1a3321] rounded-lg p-3 text-xs text-[#8da494]">
          <div className="flex items-center gap-1.5 font-bold text-white mb-1 text-[11px]">
            <HelpCircle className="w-3.5 h-3.5 text-[#4ade80]" /> Standard Specifications
          </div>
          <p className="text-[10px] text-[#8da494] font-mono leading-snug">
            Hill 4-PL • Z'-Factor QC • DAPI/Calcein Split
          </p>
        </div>

        <button
          id="logout-btn"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[#8da494] hover:text-red-400 hover:bg-red-950/30 border border-[#1a3321] hover:border-red-900/40 transition"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out Workspace
        </button>
      </div>
    </aside>
  );
};

