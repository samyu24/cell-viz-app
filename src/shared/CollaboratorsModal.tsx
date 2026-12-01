import React, { useState } from 'react';
import { Users, UserPlus, Trash2, X, CheckCircle, Shield } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

interface Collaborator {
  experiment_id: string;
  user_id: string;
  user_email: string;
  permission: 'view' | 'edit';
}

interface CollaboratorsModalProps {
  experimentId: string;
  isOpen: boolean;
  onClose: () => void;
  collaborators: Collaborator[];
  onUpdate: () => void;
}

export const CollaboratorsModal: React.FC<CollaboratorsModalProps> = ({
  experimentId,
  isOpen,
  onClose,
  collaborators,
  onUpdate,
}) => {
  const { token } = useAuth();
  const [email, setEmail] = useState<string>('');
  const [permission, setPermission] = useState<'view' | 'edit'>('view');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAddCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    try {
      const res = await fetch(`/api/experiments/${experimentId}/collaborators`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email, permission }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add collaborator');

      setSuccess(`Added ${email} with ${permission} permission.`);
      setEmail('');
      onUpdate();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveCollaborator = async (userId: string) => {
    try {
      const res = await fetch(`/api/experiments/${experimentId}/collaborators/${userId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        onUpdate();
      }
    } catch (err) {
      console.error('Failed to remove collaborator:', err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-700" />
            <h3 className="text-base font-bold text-slate-900">Manage Collaborators</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && <div className="p-2.5 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200">{error}</div>}
          {success && <div className="p-2.5 bg-emerald-50 text-emerald-800 text-xs rounded-lg border border-emerald-200 flex items-center gap-1.5"><CheckCircle className="w-3.5 h-3.5 text-emerald-600" /> {success}</div>}

          <form onSubmit={handleAddCollaborator} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Invite Researcher by Email
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  placeholder="colleague@lab.org"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-600 font-mono"
                />
                <select
                  value={permission}
                  onChange={(e) => setPermission(e.target.value as any)}
                  className="px-2 py-2 border border-slate-300 rounded-lg text-xs bg-slate-50 font-medium"
                >
                  <option value="view">View</option>
                  <option value="edit">Edit</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2 bg-[#0d1f13] hover:bg-emerald-950 text-white font-medium rounded-lg text-xs flex items-center justify-center gap-1.5 transition"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add Collaborator
            </button>
          </form>

          <div className="border-t border-slate-100 pt-3">
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Current Access ({collaborators.length})
            </h4>
            {collaborators.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No external collaborators invited yet.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {collaborators.map((c) => (
                  <div
                    key={c.user_id}
                    className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-800 font-mono">{c.user_email}</div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-1">
                        <Shield className="w-3 h-3 text-emerald-600" /> {c.permission.toUpperCase()} Access
                      </div>
                    </div>
                    <button
                      onClick={() => handleRemoveCollaborator(c.user_id)}
                      className="text-slate-400 hover:text-red-600 p-1"
                      title="Remove Collaborator"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
