import { useState } from 'react';
import { X } from 'lucide-react';
import type {
  SlaPolicy,
  Ticket,
  TicketCategory,
  TicketPriority,
  UserProfile,
} from '../types/helpdesk';
import { api, ApiError } from '../lib/api';

interface ReportIncidentModalProps {
  open: boolean;
  token: string | null;
  currentUser: UserProfile | null;
  policies: SlaPolicy[];
  onClose: () => void;
  onCreated: (ticket: Ticket) => void;
  onOpenAuth: () => void;
}

const CATEGORIES: TicketCategory[] = [
  'Network & VPN',
  'Cloud & Servers',
  'Identity & IAM',
  'Endpoint Hardware',
  'Enterprise Apps',
  'Security & Phishing',
];

export function ReportIncidentModal({
  open,
  token,
  currentUser,
  policies,
  onClose,
  onCreated,
  onOpenAuth,
}: ReportIncidentModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TicketCategory>('Network & VPN');
  const [priority, setPriority] = useState<TicketPriority>('P2');
  const [description, setDescription] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const selectedPolicy = policies.find((p) => p.priority === priority);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      onOpenAuth();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const tags = tagsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.createTicket(
        { title, description, category, priority, tags },
        token,
      );
      setTitle('');
      setDescription('');
      setTagsRaw('');
      onCreated(res.ticket);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create incident ticket.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]">
      <div
        className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
        role="dialog"
        aria-label="Report IT Incident"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Report Technical Incident</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Submits directly to POST /api/tickets with automated SLA targets
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!currentUser ? (
          <div className="p-6 space-y-4">
            <p className="text-sm text-slate-600">
              Sign in or register an employee/admin account to log a tracked support incident.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                Sign In / Claim Access
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Incident Summary
              </label>
              <input
                type="text"
                required
                minLength={5}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., WireGuard VPN gateway dropping packets for EMEA engineering"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Service Domain
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TicketCategory)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 bg-white focus:outline-none focus:border-blue-600"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Priority Level
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TicketPriority)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="P1">P1 — Critical Outage</option>
                  <option value="P2">P2 — High Impact</option>
                  <option value="P3">P3 — Medium Impact</option>
                  <option value="P4">P4 — Low / Request</option>
                </select>
              </div>
            </div>

            {selectedPolicy && (
              <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>
                  SLA Target:{' '}
                  <span className="font-mono font-medium text-slate-900">
                    {selectedPolicy.responseHours}h response / {selectedPolicy.resolutionHours}h resolve
                  </span>
                </span>
                <span>
                  Initial Tier:{' '}
                  <span className="font-mono font-medium text-slate-900">
                    {selectedPolicy.defaultTier}
                  </span>
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Technical Description & Reproduction Steps
              </label>
              <textarea
                required
                minLength={10}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Include affected hosts, error codes, OS version, and user impact..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tags (comma-separated, optional)
              </label>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="vpn, dns, macos"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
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
                {busy ? 'Submitting...' : 'Submit Incident'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
