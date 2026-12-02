import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import type { AuthStatusResponse, UserProfile } from '../types/helpdesk';
import { api, ApiError } from '../lib/api';

interface AuthModalProps {
  open: boolean;
  authStatus: AuthStatusResponse | null;
  onClose: () => void;
  onAuthenticated: (user: UserProfile, token: string) => void;
}

export function AuthModal({
  open,
  authStatus,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const needsAdminClaim = Boolean(
    authStatus && !authStatus.adminClaimed && !authStatus.hasEnvPasscode,
  );
  const [mode, setMode] = useState<'claim' | 'login' | 'register'>(
    needsAdminClaim ? 'claim' : 'login',
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('IT Operations');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const activeMode =
    mode === 'claim' && !needsAdminClaim ? 'login' : mode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (activeMode === 'claim') {
        const res = await api.claimAdmin({ name, email, password });
        onAuthenticated(res.user, res.token);
        onClose();
      } else if (activeMode === 'register') {
        const res = await api.registerEmployee({ name, email, department, password });
        onAuthenticated(res.user, res.token);
        onClose();
      } else {
        const res = await api.login({ email: email.trim() || undefined, password });
        onAuthenticated(res.user, res.token);
        onClose();
      }
      setPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]">
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
        role="dialog"
        aria-label="Workspace Authentication"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-semibold text-slate-900">
              {activeMode === 'claim'
                ? 'First-Run Admin Setup'
                : activeMode === 'register'
                  ? 'Register Employee Account'
                  : 'Sign In to OpsDesk'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
            aria-label="Close authentication modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-6 pt-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {needsAdminClaim && (
              <button
                type="button"
                onClick={() => {
                  setMode('claim');
                  setError(null);
                }}
                className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeMode === 'claim'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Claim Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeMode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeMode === 'register'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Employee Sign Up
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {activeMode === 'claim' && (
            <p className="text-xs text-slate-600 leading-relaxed">
              No administrator has claimed this workspace yet. Set up the primary Admin account to unlock full RBAC user management, SLA sweeps, and ticket triage.
            </p>
          )}

          {error && (
            <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md">
              {error}
            </div>
          )}

          {(activeMode === 'claim' || activeMode === 'register') && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {activeMode === 'login' && authStatus?.hasEnvPasscode
                ? 'Work Email (optional for Admin passcode)'
                : 'Work Email'}
            </label>
            <input
              type="email"
              required={!(activeMode === 'login' && authStatus?.hasEnvPasscode)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex.morgan@company.com"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          {activeMode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Product Engineering"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {activeMode === 'login' && authStatus?.hasEnvPasscode
                ? 'Password or Admin Passcode'
                : 'Password (min 8 characters)'}
            </label>
            <input
              type="password"
              required
              minLength={activeMode === 'login' ? 1 : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg"
            >
              {busy
                ? 'Verifying...'
                : activeMode === 'claim'
                  ? 'Claim Admin & Sign In'
                  : activeMode === 'register'
                    ? 'Create Employee Account'
                    : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
