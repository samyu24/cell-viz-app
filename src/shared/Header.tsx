import React from 'react';
import { Search, Plus, ShieldCheck, Microscope, RefreshCw } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

interface HeaderProps {
  title: string;
  subtitle?: string;
  onNewExperiment?: () => void;
  onRefresh?: () => void;
  searchTerm?: string;
  setSearchTerm?: (val: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  onNewExperiment,
  onRefresh,
  searchTerm,
  setSearchTerm,
}) => {
  const { user } = useAuth();

  return (
    <header className="bg-white border-b border-[#d1e0d6] px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky top-0 z-20">
      <div>
        <h1 className="text-xl font-bold text-[#1a3321] tracking-tight flex items-center gap-2">
          {title}
        </h1>
        {subtitle && <p className="text-xs text-[#8da494] mt-0.5 font-medium">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-3">
        {setSearchTerm !== undefined && (
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#8da494]" />
            <input
              id="header-search-input"
              type="text"
              placeholder="Search experiments..."
              value={searchTerm || ''}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-3 py-1.5 rounded-lg border border-[#d1e0d6] bg-[#f9fbf9] text-xs text-[#1a3321] focus:outline-none focus:ring-2 focus:ring-[#2d5a3c] w-48 sm:w-64 font-mono"
            />
          </div>
        )}

        {onRefresh && (
          <button
            id="header-refresh-btn"
            onClick={onRefresh}
            title="Refresh Data"
            className="p-2 text-[#8da494] hover:text-[#1a3321] hover:bg-[#eef5f1] rounded-lg border border-[#d1e0d6] transition"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        )}

        {onNewExperiment && user?.role !== 'viewer' && (
          <button
            id="new-experiment-btn"
            onClick={onNewExperiment}
            className="px-3.5 py-1.5 bg-[#0d1f13] hover:bg-[#1a3321] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition border border-[#1a3321]"
          >
            <Plus className="w-4 h-4 text-[#4ade80]" /> New Experiment
          </button>
        )}

        <div className="hidden md:flex items-center gap-2 pl-3 border-l border-[#d1e0d6]">
          <div className="w-7 h-7 rounded-full bg-[#eef5f1] text-[#2d5a3c] font-bold text-xs flex items-center justify-center border border-[#d1e0d6]">
            {user?.name?.[0] || user?.email[0].toUpperCase()}
          </div>
          <span className="text-xs font-semibold text-[#1a3321] max-w-[120px] truncate">
            {user?.name || user?.email.split('@')[0]}
          </span>
        </div>
      </div>
    </header>
  );
};
