import { ArrowUpCircle, RefreshCw } from 'lucide-react';
import type { SlaPolicy, Ticket, UserRole } from '../types/helpdesk';
import {
  formatSlaCountdown,
  priorityTextClass,
  slaHealthTextClass,
  statusTextClass,
} from '../lib/format';

interface EscalationViewProps {
  policies: SlaPolicy[];
  urgentTickets: Ticket[];
  loading: boolean;
  userRole?: UserRole;
  sweepBusy: boolean;
  sweepFeedback: string | null;
  onRunSweep: () => Promise<void>;
  onSelectTicket: (ticket: Ticket) => void;
  onEscalateDirect: (ticket: Ticket) => Promise<void>;
}

export function EscalationView({
  policies,
  urgentTickets,
  loading,
  userRole,
  sweepBusy,
  sweepFeedback,
  onRunSweep,
  onSelectTicket,
  onEscalateDirect,
}: EscalationViewProps) {
  const canSweep = userRole === 'admin' || userRole === 'manager';
  const canEscalate = userRole === 'admin' || userRole === 'manager' || userRole === 'agent';

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Priority-Based SLA & Escalation Matrix
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Response targets, resolution windows, and active tickets requiring escalation intervention
          </p>
        </div>

        <div className="flex items-center gap-3">
          {sweepFeedback && (
            <span className="text-xs font-medium text-emerald-700">{sweepFeedback}</span>
          )}
          <button
            type="button"
            disabled={!canSweep || sweepBusy}
            onClick={onRunSweep}
            title={canSweep ? 'Scan active queue and escalate breached/at-risk tickets' : 'Requires IT Manager or Admin role'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${sweepBusy ? 'animate-spin' : ''}`} />
            {sweepBusy ? 'Scanning Queue...' : 'Run SLA Escalation Sweep'}
          </button>
        </div>
      </div>

      {/* SLA Policy Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Configured SLA Policy Tiers</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Escalation path: L1 Service Desk &rarr; L2 Systems Engineering &rarr; L3 Infrastructure &rarr; Incident Command
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2.5 pl-6 pr-4">Priority</th>
                <th className="py-2.5 px-4">Classification</th>
                <th className="py-2.5 px-4 text-right">First Response Target</th>
                <th className="py-2.5 px-4 text-right">Resolution Target</th>
                <th className="py-2.5 px-4 text-right">At-Risk Threshold</th>
                <th className="py-2.5 pl-4 pr-6">Initial Routing Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {policies.map((pol) => (
                <tr key={pol.priority}>
                  <td className={`py-3 pl-6 pr-4 font-mono ${priorityTextClass(pol.priority)}`}>
                    {pol.priority}
                  </td>
                  <td className="py-3 px-4 text-slate-800">{pol.label}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {pol.responseHours} hrs
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {pol.resolutionHours} hrs
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                    {pol.autoEscalateAtPercent}% elapsed
                  </td>
                  <td className="py-3 pl-4 pr-6 font-mono text-xs text-slate-700">
                    {pol.defaultTier}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Active Breached & At-Risk Queue */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Active Breached & At-Risk Escalation Watchlist
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {urgentTickets.length} unresolved tickets exceeding or approaching SLA thresholds
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading escalation watchlist...</div>
        ) : urgentTickets.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            All active tickets are currently operating within nominal SLA thresholds.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-6 pr-3">Ticket ID</th>
                  <th className="py-2.5 px-3">Incident</th>
                  <th className="py-2.5 px-3">Priority</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">SLA State</th>
                  <th className="py-2.5 px-3">Current Tier</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {urgentTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50 transition-colors">
                    <td
                      onClick={() => onSelectTicket(t)}
                      className="py-3 pl-6 pr-3 font-mono text-xs font-medium text-blue-700 cursor-pointer whitespace-nowrap"
                    >
                      {t.ticketNumber}
                    </td>
                    <td
                      onClick={() => onSelectTicket(t)}
                      className="py-3 px-3 max-w-md cursor-pointer"
                    >
                      <div className="font-medium text-slate-900 truncate">{t.title}</div>
                      <div className="text-xs text-slate-500">
                        {t.category} · {t.assigneeName || 'Unassigned'}
                      </div>
                    </td>
                    <td className={`py-3 px-3 font-mono text-xs ${priorityTextClass(t.priority)}`}>
                      {t.priority}
                    </td>
                    <td className={`py-3 px-3 text-xs ${statusTextClass(t.status)}`}>
                      {t.status}
                    </td>
                    <td className="py-3 px-3 text-xs whitespace-nowrap">
                      <span className={slaHealthTextClass(t.slaHealth)}>{t.slaHealth}</span>
                      <span className="text-slate-400 mx-1">·</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {formatSlaCountdown(t.slaResolveDueAt, t.status)}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {t.escalationTier}
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                      {canEscalate && t.escalationTier !== 'Incident Command' ? (
                        <button
                          type="button"
                          onClick={() => onEscalateDirect(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-md"
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          Escalate
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectTicket(t)}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          Inspect
                        </button>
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
