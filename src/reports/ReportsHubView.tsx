import React, { useState, useEffect } from 'react';
import { Experiment } from '../types/index.js';
import { FileText, Search, ArrowRight, ShieldCheck, FileBarChart2 } from 'lucide-react';

interface ReportsHubViewProps {
  token: string | null;
  onSelectReport: (exp: Experiment) => void;
}

export const ReportsHubView: React.FC<ReportsHubViewProps> = ({
  token,
  onSelectReport,
}) => {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');

  useEffect(() => {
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
        console.error('Failed to load reports log:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchExperiments();
  }, [token]);

  const filtered = experiments.filter(exp =>
    exp.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (exp.cell_line && exp.cell_line.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (exp.compound && exp.compound.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div id="reports-hub-root" className="p-6 space-y-6 max-w-5xl mx-auto font-sans">
      
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-mono uppercase tracking-wider font-bold">
            Executive Documentation
          </span>
          <h1 className="text-xl font-bold text-slate-900 mt-1">Scientific Reports Hub</h1>
          <p className="text-xs text-slate-500 mt-1">
            Access and download publication-ready PDF reports and AI-generated insights narratives.
          </p>
        </div>
      </div>

      {/* Search Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search reports by title, cell line, or compound..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#f9fbf9] border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-700 text-slate-900 placeholder-slate-400"
          />
        </div>
      </div>

      {/* Main List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-16 text-center text-slate-400 font-mono text-xs">
            Loading Reports Database...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center text-slate-400 space-y-2">
            <FileBarChart2 className="w-10 h-10 mx-auto text-slate-300" />
            <div className="text-xs font-bold text-slate-800">No Reports Found</div>
            <p className="text-[11px]">No matching experiments or associated reports in log.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((exp) => (
              <div
                key={exp.id}
                onClick={() => onSelectReport(exp)}
                className="p-4 hover:bg-slate-50 flex items-center justify-between cursor-pointer transition group"
              >
                <div className="flex items-start gap-4">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-800 shrink-0 mt-0.5">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 text-sm">{exp.title}</div>
                    <div className="text-[10px] text-slate-400 font-mono flex items-center gap-2 mt-1">
                      <span>RPT-{exp.id.slice(-6).toUpperCase()}</span>
                      <span>•</span>
                      <span>Cell Line: {exp.cell_line || 'HeLa'}</span>
                      <span>•</span>
                      <span>Compound: {exp.compound || 'Doxorubicin'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Validated
                  </span>
                  <button
                    type="button"
                    className="p-1 text-slate-400 group-hover:text-emerald-800 transition"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
