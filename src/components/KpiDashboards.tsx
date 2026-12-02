import { useState } from 'react';
import { ArrowUpRight, RefreshCw, ShieldAlert } from 'lucide-react';
import type { KpiBundle, TicketCategory, TicketPriority, UserRole } from '../types/helpdesk';
import { getInitials, priorityTextClass } from '../lib/format';

interface KpiDashboardsProps {
  kpis: KpiBundle | null;
  loading: boolean;
  userRole?: UserRole;
  onNavigateQueue: (filters: {
    status?: string;
    priority?: TicketPriority | 'All';
    category?: TicketCategory | 'All';
    slaHealth?: string;
    assigneeId?: string;
  }) => void;
  onRunSlaSweep: () => Promise<void>;
  sweepBusy: boolean;
  sweepFeedback: string | null;
}

type BoardFocus = 'all' | 'status' | 'sla' | 'issues' | 'workload';

export function KpiDashboards({
  kpis,
  loading,
  userRole,
  onNavigateQueue,
  onRunSlaSweep,
  sweepBusy,
  sweepFeedback,
}: KpiDashboardsProps) {
  const [focus, setFocus] = useState<BoardFocus>('all');
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);

  if (loading && !kpis) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (!kpis) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
        <p className="text-sm text-slate-600">Unable to load KPI analytics.</p>
      </div>
    );
  }

  const { statusDashboard, slaDashboard, issuesDashboard, workloadDashboard } = kpis;
  const activeBacklog =
    statusDashboard.openCount + statusDashboard.inProgressCount + statusDashboard.pendingCount;
  const maxTrendValue = Math.max(
    1,
    ...statusDashboard.dailyTrend.map((d) => Math.max(d.created, d.resolved)),
  );
  const canRunSweep = userRole === 'admin' || userRole === 'manager';

  return (
    <div className="space-y-8">
      {/* Dashboard Header & Segmented View Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            IT Service Operations & KPI Dashboards
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live metrics across {statusDashboard.totalTickets.toLocaleString()} tickets · Updated{' '}
            <span className="font-mono tabular-nums text-slate-700">
              {new Date(kpis.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {[
            { id: 'all', label: 'All 4 Dashboards' },
            { id: 'status', label: '01. Ticket Status' },
            { id: 'sla', label: '02. SLA Tracking' },
            { id: 'issues', label: '03. Issue Monitoring' },
            { id: 'workload', label: '04. Team Workload' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFocus(tab.id as BoardFocus)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                focus === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top 4-Column Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateQueue({ status: 'All' })}
          className="text-left bg-white border border-slate-200 rounded-lg p-5 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Ticket Queue</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {statusDashboard.totalTickets}
            </span>
            <span className="text-xs text-slate-500">
              {statusDashboard.resolvedCount + statusDashboard.closedCount} resolved
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateQueue({ status: 'Open' })}
          className="text-left bg-white border border-slate-200 rounded-lg p-5 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Active Backlog</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {activeBacklog}
            </span>
            <span className="text-xs text-amber-700 font-medium tabular-nums">
              {statusDashboard.unassignedCount} unassigned
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateQueue({ slaHealth: 'Breached' })}
          className="text-left bg-white border border-slate-200 rounded-lg p-5 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>SLA Compliance Rate</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {slaDashboard.overallComplianceRate}%
            </span>
            <span className="text-xs text-red-700 font-medium tabular-nums">
              {slaDashboard.breachedCount} breached · {slaDashboard.atRiskCount} at risk
            </span>
          </div>
        </button>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500 font-medium">Resolution Velocity</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {slaDashboard.avgMttrHours}h
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              MTTR · {slaDashboard.avgFirstResponseHours}h FRT
            </span>
          </div>
        </div>
      </div>

      {/* DASHBOARD 1: Ticket Status & Volume */}
      {(focus === 'all' || focus === 'status') && (
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-5 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                01. Ticket Status & Volume Velocity
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Lifecycle distribution and 14-day daily incident inflow vs. resolution throughput
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-blue-600 rounded-xs inline-block" />
                Created
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-emerald-600 rounded-xs inline-block" />
                Resolved
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6">
            {/* 14-day SVG Bar Chart */}
            <div className="lg:col-span-8">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-slate-600">14-Day Ticket Flow</span>
                {hoveredDayIndex !== null && statusDashboard.dailyTrend[hoveredDayIndex] && (
                  <span className="text-xs font-mono tabular-nums text-slate-700">
                    {statusDashboard.dailyTrend[hoveredDayIndex].label}:{' '}
                    {statusDashboard.dailyTrend[hoveredDayIndex].created} created ·{' '}
                    {statusDashboard.dailyTrend[hoveredDayIndex].resolved} resolved
                  </span>
                )}
              </div>

              <div className="w-full h-52 flex items-end gap-1.5 pt-4 pb-1 border-b border-slate-200">
                {statusDashboard.dailyTrend.map((day, idx) => {
                  const createdPct = Math.round((day.created / maxTrendValue) * 100);
                  const resolvedPct = Math.round((day.resolved / maxTrendValue) * 100);
                  return (
                    <div
                      key={day.date}
                      onMouseEnter={() => setHoveredDayIndex(idx)}
                      onMouseLeave={() => setHoveredDayIndex(null)}
                      className="flex-1 h-full flex flex-col justify-end group cursor-default"
                    >
                      <div className="flex items-end justify-center gap-1 h-40">
                        <div
                          className="w-2.5 sm:w-3 bg-blue-600 group-hover:bg-blue-700 rounded-t-xs transition-colors"
                          style={{ height: `${Math.max(4, createdPct)}%` }}
                          title={`${day.label}: ${day.created} created`}
                        />
                        <div
                          className="w-2.5 sm:w-3 bg-emerald-600 group-hover:bg-emerald-700 rounded-t-xs transition-colors"
                          style={{ height: `${Math.max(4, resolvedPct)}%` }}
                          title={`${day.label}: ${day.resolved} resolved`}
                        />
                      </div>
                      <span className="mt-2 text-[10px] font-mono tabular-nums text-slate-500 text-center truncate">
                        {idx % 2 === 0 ? day.label.replace(' ', '\u00A0') : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Status Breakdown & Backlog Age */}
            <div className="lg:col-span-4 space-y-6">
              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-3">Queue by Status</h3>
                <div className="space-y-2.5">
                  {[
                    { label: 'Open', count: statusDashboard.openCount, barClass: 'bg-blue-600' },
                    { label: 'In Progress', count: statusDashboard.inProgressCount, barClass: 'bg-indigo-600' },
                    { label: 'Pending', count: statusDashboard.pendingCount, barClass: 'bg-amber-600' },
                    { label: 'Resolved', count: statusDashboard.resolvedCount, barClass: 'bg-emerald-600' },
                    { label: 'Closed', count: statusDashboard.closedCount, barClass: 'bg-slate-400' },
                  ].map((row) => {
                    const pct = Math.round((row.count / (statusDashboard.totalTickets || 1)) * 100);
                    return (
                      <button
                        key={row.label}
                        type="button"
                        onClick={() => onNavigateQueue({ status: row.label })}
                        className="w-full text-left group"
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-slate-700 group-hover:text-blue-700 font-medium">
                            {row.label}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {row.count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-xs overflow-hidden">
                          <div className={`h-full ${row.barClass}`} style={{ width: `${pct}%` }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-700 mb-2.5">Active Backlog Age</h3>
                <div className="grid grid-cols-2 gap-2">
                  {statusDashboard.ageBuckets.map((b) => (
                    <div
                      key={b.bucket}
                      className="flex items-center justify-between px-3 py-2 bg-slate-50 rounded-md border border-slate-200/70"
                    >
                      <span className="text-xs text-slate-600">{b.bucket}</span>
                      <span className="text-xs font-mono font-semibold tabular-nums text-slate-900">
                        {b.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* DASHBOARD 2: SLA Tracking & Compliance */}
      {(focus === 'all' || focus === 'sla') && (
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                02. SLA Tracking & Escalation Compliance
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Target resolution adherence by priority level and active breach posture
              </p>
            </div>
            <div className="flex items-center gap-3">
              {sweepFeedback && (
                <span className="text-xs font-medium text-emerald-700">{sweepFeedback}</span>
              )}
              {canRunSweep ? (
                <button
                  type="button"
                  onClick={onRunSlaSweep}
                  disabled={sweepBusy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sweepBusy ? 'animate-spin' : ''}`} />
                  {sweepBusy ? 'Running Sweep...' : 'Run SLA Escalation Sweep'}
                </button>
              ) : (
                <span className="text-xs text-slate-500">
                  Manager/Admin sign-in required for SLA sweep
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-slate-100">
            <div>
              <div className="text-xs text-slate-500">Within SLA (Nominal)</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700">
                {slaDashboard.nominalCount + slaDashboard.metCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">At Risk (&ge;75–90% Elapsed)</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-amber-700">
                {slaDashboard.atRiskCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">SLA Breached</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-red-700">
                {slaDashboard.breachedCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Avg First Response</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                {slaDashboard.avgFirstResponseHours} hrs
              </div>
            </div>
          </div>

          <div className="overflow-x-auto pt-4">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Priority</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Within SLA</th>
                  <th className="py-2.5 px-4 text-right">At Risk</th>
                  <th className="py-2.5 px-4 text-right">Breached</th>
                  <th className="py-2.5 px-4">Compliance</th>
                  <th className="py-2.5 pl-4 text-right">Avg MTTR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {slaDashboard.byPriority.map((row) => (
                  <tr
                    key={row.priority}
                    onClick={() => onNavigateQueue({ priority: row.priority })}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className={`py-3 pr-4 font-mono ${priorityTextClass(row.priority)}`}>
                      {row.priority}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {row.total}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {row.nominalOrMet}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                      {row.atRisk}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                      {row.breached}
                    </td>
                    <td className="py-3 px-4 min-w-[160px]">
                      <div className="flex items-center gap-2.5">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-xs overflow-hidden">
                          <div
                            className={`h-full ${
                              row.complianceRate >= 85
                                ? 'bg-emerald-600'
                                : row.complianceRate >= 70
                                  ? 'bg-amber-600'
                                  : 'bg-red-600'
                            }`}
                            style={{ width: `${row.complianceRate}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-700 w-12 text-right">
                          {row.complianceRate}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pl-4 text-right font-mono tabular-nums text-slate-700">
                      {row.avgMttrHours}h
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* DASHBOARD 3: Issue Monitoring & Hotspots */}
      {(focus === 'all' || focus === 'issues') && (
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="pb-5 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              03. Issue Monitoring & Infrastructure Hotspots
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Incident concentration across IT domains, escalation tiers, and recurring root-cause signals
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6">
            <div className="lg:col-span-7 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2 pr-4">Service Domain</th>
                    <th className="py-2 px-3 text-right">Total</th>
                    <th className="py-2 px-3 text-right">Active</th>
                    <th className="py-2 px-3 text-right">Breached</th>
                    <th className="py-2 pl-3 text-right">Escalated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {issuesDashboard.byCategory.map((cat) => (
                    <tr
                      key={cat.category}
                      onClick={() => onNavigateQueue({ category: cat.category })}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-4 font-medium text-slate-900">{cat.category}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {cat.total}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-blue-700">
                        {cat.open}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700">
                        {cat.breached}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums text-amber-700">
                        {cat.escalated}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-3">
                  Escalation Tier Distribution
                </h3>
                <div className="space-y-2.5">
                  {issuesDashboard.byEscalationTier.map((item) => (
                    <div key={item.tier} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{item.tier}</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {item.count} ({item.percentage}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-xs overflow-hidden">
                        <div
                          className={`h-full ${
                            item.tier === 'Incident Command'
                              ? 'bg-red-600'
                              : item.tier === 'L3'
                                ? 'bg-amber-600'
                                : item.tier === 'L2'
                                  ? 'bg-blue-600'
                                  : 'bg-slate-500'
                          }`}
                          style={{ width: `${Math.max(3, item.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-700 mb-2.5">
                  Top Recurring Root-Cause Tags
                </h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
                  {issuesDashboard.topTags.map((tag) => (
                    <div
                      key={tag.tag}
                      className="flex items-center justify-between py-1 border-b border-slate-100"
                    >
                      <span className="font-mono text-slate-700">{tag.tag}</span>
                      <span className="font-mono tabular-nums text-slate-500">{tag.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* DASHBOARD 4: Agent Workload & Throughput */}
      {(focus === 'all' || focus === 'workload') && (
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-5 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                04. Support Engineer Workload & Throughput
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Active queue distribution, SLA adherence, and mean time to resolution per assignee
              </p>
            </div>
            {statusDashboard.unassignedCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigateQueue({ assigneeId: 'unassigned' })}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                {statusDashboard.unassignedCount} unassigned tickets awaiting triage
              </button>
            )}
          </div>

          <div className="overflow-x-auto pt-4">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Engineer</th>
                  <th className="py-2.5 px-4">Team & Tier</th>
                  <th className="py-2.5 px-4 text-right">Active Load</th>
                  <th className="py-2.5 px-4 text-right">Resolved</th>
                  <th className="py-2.5 px-4 text-right">Breached Active</th>
                  <th className="py-2.5 px-4 text-right">SLA Adherence</th>
                  <th className="py-2.5 pl-4 text-right">Avg MTTR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {workloadDashboard.agents.map((ag) => (
                  <tr
                    key={ag.agentId}
                    onClick={() => onNavigateQueue({ assigneeId: ag.agentId })}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 flex items-center justify-center shrink-0">
                          {getInitials(ag.agentName)}
                        </span>
                        <span className="font-medium text-slate-900 whitespace-nowrap">
                          {ag.agentName}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {ag.department} · <span className="font-mono text-slate-700">{ag.tier}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {ag.activeTickets}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {ag.resolvedTickets}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                      {ag.breachedActive}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {ag.slaAdherenceRate}%
                    </td>
                    <td className="py-3 pl-4 text-right font-mono tabular-nums text-slate-700">
                      {ag.avgMttrHours}h
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
