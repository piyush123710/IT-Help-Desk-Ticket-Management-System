import type { SlaHealth, TicketPriority, TicketStatus, UserRole } from '../types/helpdesk';

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatSlaCountdown(resolveDueAt: string, status: TicketStatus): string {
  if (status === 'Resolved' || status === 'Closed') return 'Completed';
  const diffMs = new Date(resolveDueAt).getTime() - Date.now();
  const absMins = Math.abs(Math.round(diffMs / 60_000));
  const hrs = Math.floor(absMins / 60);
  const mins = absMins % 60;
  const label = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
  return diffMs >= 0 ? `${label} left` : `${label} overdue`;
}

export function priorityTextClass(priority: TicketPriority): string {
  switch (priority) {
    case 'P1':
      return 'text-red-700 font-semibold';
    case 'P2':
      return 'text-amber-700 font-semibold';
    case 'P3':
      return 'text-blue-700 font-medium';
    case 'P4':
      return 'text-slate-600 font-medium';
  }
}

export function slaHealthTextClass(health?: SlaHealth): string {
  switch (health) {
    case 'Breached':
      return 'text-red-700 font-semibold';
    case 'At Risk':
      return 'text-amber-700 font-semibold';
    case 'Met':
      return 'text-emerald-700 font-medium';
    case 'Nominal':
    default:
      return 'text-emerald-700 font-medium';
  }
}

export function statusTextClass(status: TicketStatus): string {
  switch (status) {
    case 'Open':
      return 'text-blue-700 font-medium';
    case 'In Progress':
      return 'text-indigo-700 font-medium';
    case 'Pending':
      return 'text-amber-700 font-medium';
    case 'Resolved':
      return 'text-emerald-700 font-medium';
    case 'Closed':
      return 'text-slate-500 font-medium';
  }
}

export function roleLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Administrator';
    case 'manager':
      return 'IT Manager';
    case 'agent':
      return 'Support Agent';
    case 'employee':
      return 'Employee';
  }
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}
