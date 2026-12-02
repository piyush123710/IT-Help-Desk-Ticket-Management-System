import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import type {
  AgentSummary,
  Ticket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../types/helpdesk';
import {
  formatRelativeTime,
  formatSlaCountdown,
  priorityTextClass,
  slaHealthTextClass,
  statusTextClass,
} from '../lib/format';

export interface QueueFilters {
  search: string;
  status: string;
  priority: string;
  category: string;
  slaHealth: string;
  escalationTier: string;
  assigneeId: string;
  page: number;
}

interface TicketQueueProps {
  tickets: Ticket[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  loading: boolean;
  filters: QueueFilters;
  agents: AgentSummary[];
  onChangeFilters: (next: Partial<QueueFilters>) => void;
  onResetFilters: () => void;
  onSelectTicket: (ticket: Ticket) => void;
  onOpenReportModal: () => void;
}

const STATUS_TABS: Array<'All' | TicketStatus> = [
  'All',
  'Open',
  'In Progress',
  'Pending',
  'Resolved',
  'Closed',
];

const CATEGORIES: Array<'All' | TicketCategory> = [
  'All',
  'Network & VPN',
  'Cloud & Servers',
  'Identity & IAM',
  'Endpoint Hardware',
  'Enterprise Apps',
  'Security & Phishing',
];

const PRIORITIES: Array<'All' | TicketPriority> = ['All', 'P1', 'P2', 'P3', 'P4'];

export function TicketQueue({
  tickets,
  pagination,
  loading,
  filters,
  agents,
  onChangeFilters,
  onResetFilters,
  onSelectTicket,
  onOpenReportModal,
}: TicketQueueProps) {
  const hasActiveFilters =
    filters.search !== '' ||
    filters.status !== 'All' ||
    filters.priority !== 'All' ||
    filters.category !== 'All' ||
    filters.slaHealth !== 'All' ||
    filters.escalationTier !== 'All' ||
    filters.assigneeId !== 'All';

  const startRow = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endRow = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Incident & Support Ticket Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            Showing {startRow}–{endRow} of {pagination.total} matching tickets
          </p>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => onChangeFilters({ search: e.target.value, page: 1 })}
              placeholder="Search by ticket ID (INC-1042), subject, requester, or tag..."
              className="w-full pl-9 pr-8 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => onChangeFilters({ search: '', page: 1 })}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Segmented Status Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {STATUS_TABS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => onChangeFilters({ status, page: 1 })}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filters.status === status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Secondary Dropdown Filters */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <select
            aria-label="Filter by priority"
            value={filters.priority}
            onChange={(e) => onChangeFilters({ priority: e.target.value, page: 1 })}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-600"
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p === 'All' ? 'All Priorities' : `Priority: ${p}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={filters.category}
            onChange={(e) => onChangeFilters({ category: e.target.value, page: 1 })}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-600"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by SLA health"
            value={filters.slaHealth}
            onChange={(e) => onChangeFilters({ slaHealth: e.target.value, page: 1 })}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-600"
          >
            <option value="All">All SLA States</option>
            <option value="Breached">SLA: Breached</option>
            <option value="At Risk">SLA: At Risk</option>
            <option value="Nominal">SLA: Nominal</option>
            <option value="Met">SLA: Met</option>
          </select>

          <select
            aria-label="Filter by escalation tier"
            value={filters.escalationTier}
            onChange={(e) => onChangeFilters({ escalationTier: e.target.value, page: 1 })}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-600"
          >
            <option value="All">All Escalation Tiers</option>
            <option value="L1">Tier: L1</option>
            <option value="L2">Tier: L2</option>
            <option value="L3">Tier: L3</option>
            <option value="Incident Command">Tier: Incident Command</option>
          </select>

          <select
            aria-label="Filter by assignee"
            value={filters.assigneeId}
            onChange={(e) => onChangeFilters({ assigneeId: e.target.value, page: 1 })}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-600"
          >
            <option value="All">All Assignees</option>
            <option value="unassigned">Unassigned Only</option>
            {agents.map((ag) => (
              <option key={ag.id} value={ag.id}>
                {ag.name} ({ag.tier})
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="ml-auto text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* High-Density Data Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="h-12 px-4 flex items-center gap-4 animate-pulse">
                <div className="w-20 h-3.5 bg-slate-200 rounded" />
                <div className="flex-1 h-3.5 bg-slate-100 rounded" />
                <div className="w-24 h-3.5 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">No tickets match the current filters</p>
            <p className="mt-1 text-xs text-slate-500">
              Adjust your search criteria or log a new incident report into the queue.
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={onOpenReportModal}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                Report Incident
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-4 pr-3 whitespace-nowrap">Ticket ID</th>
                  <th className="py-2.5 px-3">Subject & Domain</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Priority</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">SLA Window</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Tier</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Assignee</th>
                  <th className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {tickets.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => onSelectTicket(t)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 pl-4 pr-3 font-mono text-xs font-medium text-slate-700 whitespace-nowrap tabular-nums">
                      {t.ticketNumber}
                    </td>
                    <td className="py-2.5 px-3 max-w-md">
                      <div className="font-medium text-slate-900 truncate">{t.title}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {t.category} · {t.requesterName} ({t.requesterDepartment})
                      </div>
                    </td>
                    <td className={`py-2.5 px-3 font-mono text-xs whitespace-nowrap ${priorityTextClass(t.priority)}`}>
                      {t.priority}
                    </td>
                    <td className={`py-2.5 px-3 text-xs whitespace-nowrap ${statusTextClass(t.status)}`}>
                      {t.status}
                    </td>
                    <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                      <span className={slaHealthTextClass(t.slaHealth)}>{t.slaHealth}</span>
                      <span className="text-slate-400 mx-1">·</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {formatSlaCountdown(t.slaResolveDueAt, t.status)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs font-mono text-slate-700 whitespace-nowrap">
                      {t.escalationTier}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                      {t.assigneeName || <span className="text-amber-700 font-medium">Unassigned</span>}
                    </td>
                    <td className="py-2.5 pl-3 pr-4 text-right text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatRelativeTime(t.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50/50 text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => onChangeFilters({ page: pagination.page - 1 })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 font-medium text-slate-700"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => onChangeFilters({ page: pagination.page + 1 })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 font-medium text-slate-700"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
