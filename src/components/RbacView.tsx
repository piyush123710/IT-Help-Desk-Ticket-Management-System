import { useState } from 'react';
import { Check, Minus, UserPlus } from 'lucide-react';
import type { EscalationTier, UserProfile, UserRole } from '../types/helpdesk';
import { api, ApiError } from '../lib/api';
import { roleLabel } from '../lib/format';

interface RbacViewProps {
  token: string | null;
  currentUser: UserProfile | null;
  users: UserProfile[];
  loading: boolean;
  onRefreshUsers: () => Promise<void>;
  onOpenAuth: () => void;
}

const PERMISSION_MATRIX = [
  { capability: 'View KPI Dashboards & Public Ticket Queue', employee: true, agent: true, manager: true, admin: true },
  { capability: 'Report New Technical Incidents (POST /api/tickets)', employee: true, agent: true, manager: true, admin: true },
  { capability: 'Post Public Comments & Confirm Resolution on Own Tickets', employee: true, agent: true, manager: true, admin: true },
  { capability: 'Assign Engineers & Update Ticket Status', employee: false, agent: true, manager: true, admin: true },
  { capability: 'Author Internal Engineering Triage Notes', employee: false, agent: true, manager: true, admin: true },
  { capability: 'Execute Priority & Tier Escalations', employee: false, agent: true, manager: true, admin: true },
  { capability: 'Run Automated SLA Escalation Sweep & Inspect Staff Directory', employee: false, agent: false, manager: true, admin: true },
  { capability: 'Create Staff Accounts & Modify RBAC Roles', employee: false, agent: false, manager: false, admin: true },
];

export function RbacView({
  token,
  currentUser,
  users,
  loading,
  onRefreshUsers,
  onOpenAuth,
}: RbacViewProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Service Desk');
  const [role, setRole] = useState<UserRole>('agent');
  const [tier, setTier] = useState<EscalationTier>('L1');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'admin';
  const canViewDirectory = currentUser?.role === 'admin' || currentUser?.role === 'manager';

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    if (!token) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await api.updateUserRole(userId, newRole, token);
      await onRefreshUsers();
      setFeedback(`Updated user role to ${roleLabel(newRole)}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update role.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await api.createRbacUser(
        { name, email, role, department, tier, password },
        token,
      );
      setName('');
      setEmail('');
      setPassword('');
      setShowCreate(false);
      await onRefreshUsers();
      setFeedback('Created new RBAC user account.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create user.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Role-Based Access Control (RBAC)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Server-enforced permissions across Employee, Support Agent, IT Manager, and Administrator roles
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {showCreate ? 'Close Form' : 'Provision Staff Account'}
          </button>
        )}
      </div>

      {/* Role Permission Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Authorization Policy Matrix</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Every REST API route validates HMAC-signed Bearer credentials and role claims server-side
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2.5 pl-6 pr-4">Operation & API Scope</th>
                <th className="py-2.5 px-4 text-center">Employee</th>
                <th className="py-2.5 px-4 text-center">Support Agent</th>
                <th className="py-2.5 px-4 text-center">IT Manager</th>
                <th className="py-2.5 pl-4 pr-6 text-center">Administrator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.capability}>
                  <td className="py-3 pl-6 pr-4 font-medium text-slate-800">{row.capability}</td>
                  {(['employee', 'agent', 'manager', 'admin'] as const).map((col) => (
                    <td key={col} className="py-3 px-4 text-center">
                      {row[col] ? (
                        <Check className="w-4 h-4 text-emerald-600 mx-auto" aria-label="Allowed" />
                      ) : (
                        <Minus className="w-4 h-4 text-slate-300 mx-auto" aria-label="Restricted" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Provision User Form (Admin Only) */}
      {isAdmin && showCreate && (
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">
            Provision New Workspace User
          </h2>
          <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                placeholder="Jordan Blake"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                placeholder="jordan.blake@company.com"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">RBAC Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="employee">Employee</option>
                <option value="agent">Support Agent</option>
                <option value="manager">IT Manager</option>
                <option value="admin">Administrator</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Support Tier</label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as EscalationTier)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="L1">L1 Service Desk</option>
                <option value="L2">L2 Systems Engineering</option>
                <option value="L3">L3 Infrastructure</option>
                <option value="Incident Command">Incident Command</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                placeholder="••••••••"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                Create Account
              </button>
            </div>
          </form>
        </section>
      )}

      {/* User Directory */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Workspace User Directory</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Active directory synced with GET /api/rbac/users & PATCH /api/rbac/users/:id/role
            </p>
          </div>
          {feedback && <span className="text-xs font-medium text-emerald-700">{feedback}</span>}
          {error && <span className="text-xs font-medium text-red-700">{error}</span>}
        </div>

        {!canViewDirectory ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900">
              Administrator or IT Manager Sign-In Required
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              User directory listings and RBAC role assignments are protected by server-side access checks.
            </p>
            {!currentUser && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                Sign In / Claim Admin
              </button>
            )}
          </div>
        ) : loading ? (
          <div className="p-6 text-xs text-slate-500">Loading directory...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-6 pr-4">Name</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Department</th>
                  <th className="py-2.5 px-4">Tier</th>
                  <th className="py-2.5 pl-4 pr-6">Assigned Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pl-6 pr-4 font-medium text-slate-900">{u.name}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{u.email}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{u.department}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700">{u.tier || 'L1'}</td>
                    <td className="py-3 pl-4 pr-6">
                      {isAdmin && u.id !== currentUser?.id ? (
                        <select
                          aria-label={`Role for ${u.name}`}
                          disabled={busy}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                          className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-800"
                        >
                          <option value="employee">Employee</option>
                          <option value="agent">Support Agent</option>
                          <option value="manager">IT Manager</option>
                          <option value="admin">Administrator</option>
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-slate-800">
                          {roleLabel(u.role)}
                          {u.id === currentUser?.id ? ' (You)' : ''}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
