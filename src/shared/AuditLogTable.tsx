import React, { useEffect, useState } from 'react';
import { Shield, Clock, User, Filter, RefreshCw } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { AuditLogEntry } from '../types/index.js';

export const AuditLogTable: React.FC = () => {
  const { token } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionFilter, setActionFilter] = useState<string>('ALL');

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/audit', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } catch (err) {
      console.error('Failed to fetch audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [token]);

  const filteredLogs = actionFilter === 'ALL'
    ? logs
    : logs.filter(l => l.action === actionFilter);

  return (
    <div className="bg-white rounded-xl border border-[#d1e0d6] shadow-sm overflow-hidden">
      <div className="p-4 border-b border-[#d1e0d6] bg-[#f9fbf9] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#2d5a3c]" />
          <h2 className="text-sm font-bold text-[#1a3321]">Security & Compliance Audit Log</h2>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-[#8da494] font-mono font-medium">
            <Filter className="w-3.5 h-3.5" /> FILTER:
            <select
              id="audit-action-filter"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="px-2 py-1 bg-white border border-[#d1e0d6] rounded text-xs font-mono font-bold text-[#1a3321]"
            >
              <option value="ALL">All Actions</option>
              <option value="CREATE">CREATE</option>
              <option value="UPDATE">UPDATE</option>
              <option value="DELETE">DELETE</option>
              <option value="LOGIN">LOGIN</option>
              <option value="EXPORT">EXPORT</option>
            </select>
          </div>

          <button
            id="refresh-audit-logs-btn"
            onClick={fetchLogs}
            className="p-1.5 text-[#8da494] hover:text-[#1a3321] bg-white border border-[#d1e0d6] rounded transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#f9fbf9] border-b border-[#d1e0d6] text-[#8da494] uppercase tracking-wider font-mono text-[10px] font-bold">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0f4f1] font-mono">
            {loading ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-[#8da494] font-sans">
                  Loading audit log records...
                </td>
              </tr>
            ) : filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-[#8da494] font-sans">
                  No audit log entries match filter.
                </td>
              </tr>
            ) : (
              filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#f4f8f5] transition">
                  <td className="px-4 py-3 text-[#1a3321] whitespace-nowrap">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-[#8da494]" />
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#1a3321] font-bold whitespace-nowrap">
                    <span className="flex items-center gap-1">
                      <User className="w-3 h-3 text-[#8da494]" />
                      {log.user_email || log.user_id}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] uppercase border ${
                        log.action === 'CREATE'
                          ? 'bg-[#eef5f1] text-[#2d5a3c] border-[#d1e0d6]'
                          : log.action === 'DELETE'
                          ? 'bg-red-50 text-red-800 border-red-200'
                          : log.action === 'UPDATE'
                          ? 'bg-[#eef5f1] text-[#1a3321] border-[#d1e0d6]'
                          : 'bg-gray-100 text-gray-700 border-gray-200'
                      }`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#2d5a3c] uppercase font-bold text-[10px]">
                    {log.entity}
                  </td>
                  <td className="px-4 py-3 text-[#1a3321] font-sans truncate max-w-md text-xs">
                    {log.details || log.entity_id}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
