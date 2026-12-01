import React from 'react';
import { useAuth } from '../auth/AuthContext';
import { Settings, Shield, User, Key, Database, Cpu } from 'lucide-react';
import { AuditLogTable } from '../shared/AuditLogTable.tsx';

export const SettingsView: React.FC = () => {
  const { user } = useAuth();

  return (
    <div id="settings-view-root" className="p-6 space-y-6 max-w-7xl mx-auto font-sans">
      <div className="bg-white p-6 rounded-xl border border-[#d1e0d6] shadow-sm flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#1a3321] flex items-center gap-2">
            <Settings className="w-6 h-6 text-[#2d5a3c]" /> Platform Settings & Governance
          </h1>
          <p className="text-xs text-[#8da494] mt-1 font-medium">
            Manage user profile, JWT authentication tokens, role permissions, and system compliance
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* User Profile Card */}
        <div className="bg-white p-6 rounded-xl border border-[#d1e0d6] shadow-sm space-y-4">
          <div className="flex items-center gap-3 border-b border-[#f0f4f1] pb-4">
            <div className="w-12 h-12 rounded-xl bg-[#eef5f1] text-[#2d5a3c] font-bold text-lg flex items-center justify-center border border-[#d1e0d6]">
              {user?.name?.[0] || user?.email[0].toUpperCase()}
            </div>
            <div>
              <h3 className="font-bold text-[#1a3321] text-base">{user?.name || user?.email.split('@')[0]}</h3>
              <p className="text-xs font-mono text-[#8da494]">{user?.email}</p>
            </div>
          </div>

          <div className="space-y-3 font-mono text-xs">
            <div className="flex justify-between py-1.5 border-b border-[#f0f4f1]">
              <span className="text-[#8da494]">Account Role:</span>
              <span className="font-bold uppercase text-[#2d5a3c]">{user?.role}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#f0f4f1]">
              <span className="text-[#8da494]">User ID:</span>
              <span className="text-[#1a3321] truncate max-w-[150px] font-bold">{user?.id}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#f0f4f1]">
              <span className="text-[#8da494]">Joined Date:</span>
              <span className="text-[#1a3321] font-bold">{user?.created_at ? new Date(user.created_at).toLocaleDateString() : '2026-07-29'}</span>
            </div>
          </div>
        </div>

        {/* System Diagnostics & Backend Stack */}
        <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-[#d1e0d6] shadow-sm space-y-4">
          <h3 className="font-bold text-[#1a3321] text-base flex items-center gap-2">
            <Cpu className="w-5 h-5 text-[#2d5a3c]" /> System Architecture & Engine Diagnostics
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono text-xs">
            <div className="p-3.5 bg-[#f9fbf9] border border-[#d1e0d6] rounded-lg space-y-1">
              <div className="text-[10px] text-[#8da494] uppercase font-bold flex items-center gap-1 font-sans">
                <Database className="w-3.5 h-3.5 text-[#2d5a3c]" /> Database Engine
              </div>
              <div className="font-bold text-[#1a3321]">SQLite (cellviz.sqlite)</div>
              <div className="text-[10px] text-[#8da494] font-sans">Persistent File Database Engine</div>
            </div>

            <div className="p-3.5 bg-[#f9fbf9] border border-[#d1e0d6] rounded-lg space-y-1">
              <div className="text-[10px] text-[#8da494] uppercase font-bold flex items-center gap-1 font-sans">
                <Key className="w-3.5 h-3.5 text-[#2d5a3c]" /> Security Protocol
              </div>
              <div className="font-bold text-[#1a3321]">JWT + bcryptjs Hash</div>
              <div className="text-[10px] text-[#8da494] font-sans">24h Access Token Rotation</div>
            </div>

            <div className="p-3.5 bg-[#f9fbf9] border border-[#d1e0d6] rounded-lg space-y-1">
              <div className="text-[10px] text-[#8da494] uppercase font-bold flex items-center gap-1 font-sans">
                <Shield className="w-3.5 h-3.5 text-[#2d5a3c]" /> 4-PL Hill Engine
              </div>
              <div className="font-bold text-[#1a3321]">Nonlinear Least Squares</div>
              <div className="text-[10px] text-[#8da494] font-sans">Z'-Factor Quality Validation</div>
            </div>

            <div className="p-3.5 bg-[#f9fbf9] border border-[#d1e0d6] rounded-lg space-y-1">
              <div className="text-[10px] text-[#8da494] uppercase font-bold flex items-center gap-1 font-sans">
                <Cpu className="w-3.5 h-3.5 text-[#2d5a3c]" /> Microscopy Pipeline
              </div>
              <div className="font-bold text-[#1a3321]">Otsu Thresholding</div>
              <div className="text-[10px] text-[#8da494] font-sans">DAPI / Calcein / PI Connected Region</div>
            </div>
          </div>
        </div>
      </div>

      {/* Audit Log Section */}
      <AuditLogTable />
    </div>
  );
};
