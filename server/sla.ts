import type {
  EscalationTier,
  SlaHealth,
  SlaPolicy,
  Ticket,
  TicketPriority,
} from '../src/types/helpdesk.js';

export const SLA_POLICIES: Record<TicketPriority, SlaPolicy> = {
  P1: {
    priority: 'P1',
    label: 'Critical — Service Outage / Security Incident',
    responseHours: 1,
    resolutionHours: 4,
    autoEscalateAtPercent: 75,
    defaultTier: 'L2',
  },
  P2: {
    priority: 'P2',
    label: 'High — Major Team or System Degradation',
    responseHours: 4,
    resolutionHours: 12,
    autoEscalateAtPercent: 80,
    defaultTier: 'L1',
  },
  P3: {
    priority: 'P3',
    label: 'Medium — Single User Workflow Impact',
    responseHours: 8,
    resolutionHours: 24,
    autoEscalateAtPercent: 85,
    defaultTier: 'L1',
  },
  P4: {
    priority: 'P4',
    label: 'Low — Standard Request / Inquiry',
    responseHours: 24,
    resolutionHours: 72,
    autoEscalateAtPercent: 90,
    defaultTier: 'L1',
  },
};

export const ESCALATION_ORDER: EscalationTier[] = [
  'L1',
  'L2',
  'L3',
  'Incident Command',
];

export const PRIORITY_ORDER: TicketPriority[] = ['P4', 'P3', 'P2', 'P1'];

export function computeSlaDeadlines(priority: TicketPriority, createdAtIso: string) {
  const createdMs = new Date(createdAtIso).getTime();
  const policy = SLA_POLICIES[priority];
  return {
    slaResponseDueAt: new Date(createdMs + policy.responseHours * 3600_000).toISOString(),
    slaResolveDueAt: new Date(createdMs + policy.resolutionHours * 3600_000).toISOString(),
  };
}

export function evaluateTicketSla(
  ticket: Ticket,
  nowMs: number = Date.now(),
): { slaHealth: SlaHealth; slaElapsedPercent: number } {
  const createdMs = new Date(ticket.createdAt).getTime();
  const resolveDueMs = new Date(ticket.slaResolveDueAt).getTime();
  const totalWindow = Math.max(resolveDueMs - createdMs, 1);

  if (ticket.status === 'Resolved' || ticket.status === 'Closed') {
    const resolvedMs = ticket.resolvedAt ? new Date(ticket.resolvedAt).getTime() : new Date(ticket.updatedAt).getTime();
    const elapsedPercent = Math.round(((resolvedMs - createdMs) / totalWindow) * 100);
    return {
      slaHealth: resolvedMs <= resolveDueMs ? 'Met' : 'Breached',
      slaElapsedPercent: Math.max(0, elapsedPercent),
    };
  }

  const elapsedMs = nowMs - createdMs;
  const elapsedPercent = Math.max(0, Math.round((elapsedMs / totalWindow) * 100));
  const policy = SLA_POLICIES[ticket.priority];

  if (nowMs > resolveDueMs) {
    return { slaHealth: 'Breached', slaElapsedPercent: elapsedPercent };
  }
  if (elapsedPercent >= policy.autoEscalateAtPercent) {
    return { slaHealth: 'At Risk', slaElapsedPercent: elapsedPercent };
  }
  return { slaHealth: 'Nominal', slaElapsedPercent: elapsedPercent };
}

export function nextEscalationTier(current: EscalationTier): EscalationTier {
  const idx = ESCALATION_ORDER.indexOf(current);
  if (idx < 0 || idx >= ESCALATION_ORDER.length - 1) {
    return 'Incident Command';
  }
  return ESCALATION_ORDER[idx + 1];
}

export function nextHigherPriority(current: TicketPriority): TicketPriority {
  const idx = PRIORITY_ORDER.indexOf(current);
  if (idx < 0 || idx >= PRIORITY_ORDER.length - 1) {
    return 'P1';
  }
  return PRIORITY_ORDER[idx + 1];
}
