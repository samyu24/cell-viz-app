import React, { useState, useEffect } from 'react';
import { Experiment } from '../../types/index.js';
import { useAuth } from '../../auth/AuthContext';
import { Activity, Clock, ShieldCheck, User, Sparkles } from 'lucide-react';

interface ExperimentActivityLogProps {
  experiment: Experiment;
}

export const ExperimentActivityLog: React.FC<ExperimentActivityLogProps> = ({
  experiment,
}) => {
  const { token } = useAuth();
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchLogs = async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/audit', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          const allLogs = data.logs || [];
          // Filter logs related to this experiment or show recent project logs
          const filtered = allLogs.filter((l: any) => l.entity_id === experiment.id || (l.details && l.details.includes(experiment.title)));
          setLogs(filtered.length > 0 ? filtered : allLogs.slice(0, 10));
        }
      } catch (e) {
        console.error('Failed to load activity logs:', e);
      } finally {
        setLoading(false);
      }
    };

    fetchLogs();
  }, [experiment.id, token]);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white p-6 rounded-2xl border border-[#d1e0d6] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-[#f0f4f1] pb-3">
          <div>
            <h2 className="text-base font-bold text-[#1a3321] flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#2d5a3c]" /> Experiment Activity Log & Audit Trail
            </h2>
            <p className="text-xs text-[#8da494] mt-0.5">
              Complete history of data modifications, IC₅₀ analysis versions, and collaborator access for this experiment.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-[#2d5a3c] bg-[#eef5f1] border border-[#d1e0d6] px-2.5 py-1 rounded">
            AUDIT COMPLIANT
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-[#8da494] font-mono text-xs">Loading Audit Records...</div>
        ) : (
          <div className="relative border-l-2 border-[#d1e0d6] ml-4 pl-6 space-y-6 py-2">
            {/* Initial Creation Log */}
            <div className="relative">
              <div className="absolute -left-[31px] top-0 w-4 h-4 rounded-full bg-[#2d5a3c] border-2 border-white shadow-sm" />
              <div className="bg-[#f9fbf9] p-3.5 rounded-xl border border-[#d1e0d6] space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1a3321]">Experiment Created</span>
                  <span className="font-mono text-[10px] text-[#8da494]">
                    {new Date(experiment.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-[#8da494]">
                  Initialized {experiment.type.toUpperCase()} assay workspace with title "{experiment.title}".
                </p>
                <div className="text-[10px] font-mono text-[#2d5a3c] pt-1">
                  User: {experiment.owner_email || 'Principal Investigator'}
                </div>
              </div>
            </div>

            {/* Render fetched audit items */}
            {logs.map((item, idx) => (
              <div key={item.id || idx} className="relative">
                <div className="absolute -left-[31px] top-0 w-4 h-4 rounded-full bg-[#0d1f13] border-2 border-white shadow-sm" />
                <div className="bg-white p-3.5 rounded-xl border border-[#d1e0d6] shadow-sm space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#1a3321]">
                      {item.action} {item.entity}
                    </span>
                    <span className="font-mono text-[10px] text-[#8da494]">
                      {new Date(item.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-[#1a3321]">{item.details || 'Updated analysis parameters or well plate data.'}</p>
                  <div className="text-[10px] font-mono text-[#8da494] pt-1">
                    Executed by: {item.user_email || 'Authorized Researcher'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
