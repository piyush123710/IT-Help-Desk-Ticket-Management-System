import type {
  EscalationTier,
  KpiBundle,
  Ticket,
  TicketCategory,
  TicketPriority,
} from '../src/types/helpdesk.js';
import type { StoredUser } from './seed.js';
import { ESCALATION_ORDER, evaluateTicketSla } from './sla.js';

const CATEGORIES: TicketCategory[] = [
  'Network & VPN',
  'Cloud & Servers',
  'Identity & IAM',
  'Endpoint Hardware',
  'Enterprise Apps',
  'Security & Phishing',
];

const PRIORITIES: TicketPriority[] = ['P1', 'P2', 'P3', 'P4'];

export function computeKpiBundle(tickets: Ticket[], users: StoredUser[], nowMs: number = Date.now()): KpiBundle {
  // Enrich tickets with live SLA health
  const enriched = tickets.map((t) => ({
    ...t,
    ...evaluateTicketSla(t, nowMs),
  }));

  // 1. Status & Volume Dashboard
  let openCount = 0;
  let inProgressCount = 0;
  let pendingCount = 0;
  let resolvedCount = 0;
  let closedCount = 0;
  let unassignedCount = 0;

  for (const t of enriched) {
    if (t.status === 'Open') openCount++;
    else if (t.status === 'In Progress') inProgressCount++;
    else if (t.status === 'Pending') pendingCount++;
    else if (t.status === 'Resolved') resolvedCount++;
    else if (t.status === 'Closed') closedCount++;
    if (!t.assigneeId && t.status !== 'Resolved' && t.status !== 'Closed') {
      unassignedCount++;
    }
  }

  // 14-day inflow vs resolution
  const dailyTrend: Array<{ date: string; label: string; created: number; resolved: number }> = [];
  const dayMap = new Map<string, { created: number; resolved: number }>();
  for (let d = 13; d >= 0; d--) {
    const dt = new Date(nowMs - d * 86400_000);
    const key = dt.toISOString().slice(0, 10);
    const label = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    dayMap.set(key, { created: 0, resolved: 0 });
    dailyTrend.push({ date: key, label, created: 0, resolved: 0 });
  }

  for (const t of enriched) {
    const cDay = t.createdAt.slice(0, 10);
    const cEntry = dayMap.get(cDay);
    if (cEntry) cEntry.created += 1;
    if (t.resolvedAt) {
      const rDay = t.resolvedAt.slice(0, 10);
      const rEntry = dayMap.get(rDay);
      if (rEntry) rEntry.resolved += 1;
    }
  }

  for (const item of dailyTrend) {
    const agg = dayMap.get(item.date);
    if (agg) {
      item.created = agg.created;
      item.resolved = agg.resolved;
    }
  }

  // Active backlog age buckets
  const ageBuckets = [
    { bucket: '< 4 hrs', count: 0 },
    { bucket: '4–24 hrs', count: 0 },
    { bucket: '1–3 days', count: 0 },
    { bucket: '3+ days', count: 0 },
  ];
  for (const t of enriched) {
    if (t.status === 'Resolved' || t.status === 'Closed') continue;
    const ageHours = (nowMs - new Date(t.createdAt).getTime()) / 3600_000;
    if (ageHours < 4) ageBuckets[0].count += 1;
    else if (ageHours < 24) ageBuckets[1].count += 1;
    else if (ageHours < 72) ageBuckets[2].count += 1;
    else ageBuckets[3].count += 1;
  }

  // 2. SLA Tracking & Compliance Dashboard
  let breachedCount = 0;
  let atRiskCount = 0;
  let nominalCount = 0;
  let metCount = 0;

  let frtSumHours = 0;
  let frtSamples = 0;
  let mttrSumHours = 0;
  let mttrSamples = 0;

  for (const t of enriched) {
    if (t.slaHealth === 'Breached') breachedCount++;
    else if (t.slaHealth === 'At Risk') atRiskCount++;
    else if (t.slaHealth === 'Nominal') nominalCount++;
    else if (t.slaHealth === 'Met') metCount++;

    if (t.firstResponseAt) {
      const diff = (new Date(t.firstResponseAt).getTime() - new Date(t.createdAt).getTime()) / 3600_000;
      if (diff >= 0) {
        frtSumHours += diff;
        frtSamples++;
      }
    }
    if (t.resolvedAt) {
      const diff = (new Date(t.resolvedAt).getTime() - new Date(t.createdAt).getTime()) / 3600_000;
      if (diff >= 0) {
        mttrSumHours += diff;
        mttrSamples++;
      }
    }
  }

  const totalCount = enriched.length || 1;
  const overallComplianceRate = Number((((totalCount - breachedCount) / totalCount) * 100).toFixed(1));
  const avgFirstResponseHours = frtSamples ? Number((frtSumHours / frtSamples).toFixed(1)) : 0;
  const avgMttrHours = mttrSamples ? Number((mttrSumHours / mttrSamples).toFixed(1)) : 0;

  const byPriority = PRIORITIES.map((priority) => {
    const subset = enriched.filter((t) => t.priority === priority);
    const breached = subset.filter((t) => t.slaHealth === 'Breached').length;
    const atRisk = subset.filter((t) => t.slaHealth === 'At Risk').length;
    const nominalOrMet = subset.length - breached - atRisk;
    const resolvedSubset = subset.filter((t) => t.resolvedAt);
    const mttr = resolvedSubset.length
      ? resolvedSubset.reduce(
          (acc, t) => acc + (new Date(t.resolvedAt!).getTime() - new Date(t.createdAt).getTime()) / 3600_000,
          0,
        ) / resolvedSubset.length
      : 0;
    return {
      priority,
      total: subset.length,
      breached,
      atRisk,
      nominalOrMet,
      complianceRate: subset.length ? Number((((subset.length - breached) / subset.length) * 100).toFixed(1)) : 100,
      avgMttrHours: Number(mttr.toFixed(1)),
    };
  });

  // 3. Issue Monitoring & Hotspots Dashboard
  const byCategory = CATEGORIES.map((category) => {
    const subset = enriched.filter((t) => t.category === category);
    return {
      category,
      total: subset.length,
      open: subset.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed').length,
      breached: subset.filter((t) => t.slaHealth === 'Breached').length,
      escalated: subset.filter((t) => t.escalationCount > 0 || t.escalationTier !== 'L1').length,
    };
  }).sort((a, b) => b.total - a.total);

  const byEscalationTier = ESCALATION_ORDER.map((tier: EscalationTier) => {
    const count = enriched.filter((t) => t.escalationTier === tier).length;
    return {
      tier,
      count,
      percentage: Number(((count / totalCount) * 100).toFixed(1)),
    };
  });

  const tagCounts = new Map<string, number>();
  for (const t of enriched) {
    for (const tag of t.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }
  const topTags = Array.from(tagCounts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // 4. Agent Workload & Resolution Throughput Dashboard
  const staff = users.filter((u) => u.role === 'agent' || u.role === 'manager' || u.role === 'admin');
  const agents = staff.map((agent) => {
    const assigned = enriched.filter((t) => t.assigneeId === agent.id);
    const active = assigned.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed');
    const resolved = assigned.filter((t) => t.status === 'Resolved' || t.status === 'Closed');
    const breachedActive = active.filter((t) => t.slaHealth === 'Breached').length;
    const breachedAll = assigned.filter((t) => t.slaHealth === 'Breached').length;
    const adherence = assigned.length
      ? Number((((assigned.length - breachedAll) / assigned.length) * 100).toFixed(1))
      : 100;
    const mttr = resolved.length
      ? resolved.reduce(
          (acc, t) =>
            acc +
            (new Date(t.resolvedAt || t.updatedAt).getTime() - new Date(t.createdAt).getTime()) / 3600_000,
          0,
        ) / resolved.length
      : 0;

    return {
      agentId: agent.id,
      agentName: agent.name,
      tier: agent.tier || 'L1',
      department: agent.department,
      activeTickets: active.length,
      resolvedTickets: resolved.length,
      breachedActive,
      slaAdherenceRate: adherence,
      avgMttrHours: Number(mttr.toFixed(1)),
    };
  });

  return {
    statusDashboard: {
      totalTickets: enriched.length,
      openCount,
      inProgressCount,
      pendingCount,
      resolvedCount,
      closedCount,
      unassignedCount,
      dailyTrend,
      ageBuckets,
    },
    slaDashboard: {
      overallComplianceRate,
      breachedCount,
      atRiskCount,
      nominalCount,
      metCount,
      avgFirstResponseHours,
      avgMttrHours,
      byPriority,
    },
    issuesDashboard: {
      byCategory,
      byEscalationTier,
      topTags,
    },
    workloadDashboard: {
      agents,
    },
    generatedAt: new Date(nowMs).toISOString(),
  };
}
