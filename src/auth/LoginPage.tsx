import React, { useState } from 'react';
import { useAuth } from './AuthContext';
import { ShieldCheck, Microscope, ArrowRight, Dna, FlaskConical } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login, signup, error: authError } = useAuth();
  const [isSignup, setIsSignup] = useState<boolean>(false);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [role, setRole] = useState<'admin' | 'researcher' | 'viewer'>('researcher');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      if (isSignup) {
        await signup(email, password, name, role);
      } else {
        await login(email, password);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setIsSubmitting(false);
    }
  };



  return (
    <div id="login-page-root" className="min-h-screen flex w-full bg-[#0d1f13] text-slate-100 font-sans">
      {/* Left Branding Panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12 relative overflow-hidden bg-gradient-to-br from-[#0d1f13] via-[#122b1b] to-[#09150d] border-r border-[#1a3824]">
        <div className="absolute -right-20 -top-20 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-20 -bottom-20 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Microscope className="w-6 h-6" />
            </div>
            <span className="text-2xl font-bold tracking-tight text-white">CellViz <span className="text-emerald-400 font-mono text-xl">PRO</span></span>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-mono uppercase tracking-wider mb-6">
            <Dna className="w-3.5 h-3.5" /> High-Throughput Viability Platform
          </div>

          <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight text-white mb-6">
            Precision MTT Assay & Fluorescence Cytometry
          </h1>

          <p className="text-slate-300 text-lg leading-relaxed max-w-lg mb-8">
            CellViz Pro unifies 4-parameter logistic dose-response curve fitting, Z'-factor quality validation, and multi-channel fluorescence microscopy segmentation in one clinical-grade workspace.
          </p>

          <div className="grid grid-cols-3 gap-4 border-t border-emerald-900/40 pt-8 max-w-lg">
            <div className="bg-[#122b1b]/80 border border-emerald-800/30 rounded-lg p-3">
              <div className="text-emerald-400 font-mono text-xl font-bold">4-PL</div>
              <div className="text-slate-400 text-xs">Hill IC₅₀ Fit</div>
            </div>
            <div className="bg-[#122b1b]/80 border border-emerald-800/30 rounded-lg p-3">
              <div className="text-emerald-400 font-mono text-xl font-bold">Z' ≥ 0.7</div>
              <div className="text-slate-400 text-xs">Assay Quality</div>
            </div>
            <div className="bg-[#122b1b]/80 border border-emerald-800/30 rounded-lg p-3">
              <div className="text-emerald-400 font-mono text-xl font-bold">DAPI/AM</div>
              <div className="text-slate-400 text-xs">Channel Segmentation</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-500 flex items-center gap-4">
          <span>© 2026 CellViz Pro Academic Platform</span>
          <span>•</span>
          <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> JWT Audit Secured</span>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12 bg-[#eef5f1] text-[#1a3321]">
        <div className="w-full max-w-md bg-white p-8 rounded-xl shadow-sm border border-[#d1e0d6]">
          <div className="flex items-center gap-2 mb-2 lg:hidden">
            <FlaskConical className="w-6 h-6 text-[#2d5a3c]" />
            <span className="text-xl font-bold text-[#1a3321]">CellViz Pro</span>
          </div>

          <h2 className="text-2xl font-bold text-[#1a3321] mb-1">
            {isSignup ? 'Create Researcher Account' : 'Welcome to CellViz Pro'}
          </h2>
          <p className="text-[#8da494] text-xs font-semibold uppercase tracking-wider mb-6">
            {isSignup ? 'ENTER DETAILS TO ACCESS VIABILITY WORKSPACE' : 'SIGN IN TO ACCESS ASSAYS & MICROSCOPY PROJECTS'}
          </p>



          {(error || authError) && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-mono font-semibold">
              {error || authError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignup && (
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8da494] mb-1 font-mono">Full Name</label>
                <input
                  id="signup-name-input"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. Jane Doe"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#d1e0d6] bg-[#f9fbf9] focus:outline-none focus:ring-2 focus:ring-[#2d5a3c] text-xs font-medium text-[#1a3321]"
                />
              </div>
            )}

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8da494] mb-1 font-mono">Email Address</label>
              <input
                id="auth-email-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="researcher@lab.org"
                className="w-full px-3.5 py-2 rounded-lg border border-[#d1e0d6] bg-[#f9fbf9] focus:outline-none focus:ring-2 focus:ring-[#2d5a3c] text-xs font-mono text-[#1a3321]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8da494] mb-1 font-mono">Password</label>
              <input
                id="auth-password-input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#d1e0d6] bg-[#f9fbf9] focus:outline-none focus:ring-2 focus:ring-[#2d5a3c] text-xs font-mono text-[#1a3321]"
              />
            </div>



            <button
              id="auth-submit-btn"
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 bg-[#0d1f13] hover:bg-[#1a3321] text-white font-mono font-bold rounded-lg flex items-center justify-center gap-2 transition text-xs border border-[#1a3321]"
            >
              {isSubmitting ? 'AUTHENTICATING...' : isSignup ? 'CREATE ACCOUNT' : 'SIGN IN TO WORKSPACE'}
              <ArrowRight className="w-4 h-4 text-[#4ade80]" />
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-[#8da494] border-t border-[#f0f4f1] pt-4 font-mono">
            {isSignup ? 'Already have an account?' : "Don't have an account yet?"}{' '}
            <button
              id="toggle-auth-mode-btn"
              type="button"
              onClick={() => {
                setIsSignup(!isSignup);
                setError(null);
              }}
              className="font-bold text-[#2d5a3c] hover:underline ml-1 py-1 px-1.5 inline-block"
            >
              {isSignup ? 'SIGN IN' : 'REGISTER HERE'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
