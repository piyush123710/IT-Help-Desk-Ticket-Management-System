export type UserRole = 'admin' | 'manager' | 'agent' | 'employee';

export type TicketPriority = 'P1' | 'P2' | 'P3' | 'P4';

export type TicketStatus = 'Open' | 'In Progress' | 'Pending' | 'Resolved' | 'Closed';

export type EscalationTier = 'L1' | 'L2' | 'L3' | 'Incident Command';

export type TicketCategory =
  | 'Network & VPN'
  | 'Cloud & Servers'
  | 'Identity & IAM'
  | 'Endpoint Hardware'
  | 'Enterprise Apps'
  | 'Security & Phishing';

export type SlaHealth = 'Nominal' | 'At Risk' | 'Breached' | 'Met';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  tier?: EscalationTier;
  createdAt: string;
}

export interface AgentSummary {
  id: string;
  name: string;
  role: UserRole;
  department: string;
  tier: EscalationTier;
}

export interface TicketComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  body: string;
  isInternal: boolean;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  actorName: string;
  actorRole: string;
  detail: string;
  timestamp: string;
}

export interface Ticket {
  id: string;
  ticketNumber: string;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  escalationTier: EscalationTier;
  escalationCount: number;
  requesterId: string;
  requesterName: string;
  requesterDepartment: string;
  assigneeId: string | null;
  assigneeName: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  slaResponseDueAt: string;
  slaResolveDueAt: string;
  resolutionNotes: string | null;
  comments: TicketComment[];
  auditLog: AuditEntry[];
  slaHealth?: SlaHealth;
  slaElapsedPercent?: number;
}

export interface SlaPolicy {
  priority: TicketPriority;
  label: string;
  responseHours: number;
  resolutionHours: number;
  autoEscalateAtPercent: number;
  defaultTier: EscalationTier;
}

export interface KpiStatusDashboard {
  totalTickets: number;
  openCount: number;
  inProgressCount: number;
  pendingCount: number;
  resolvedCount: number;
  closedCount: number;
  unassignedCount: number;
  dailyTrend: Array<{
    date: string;
    label: string;
    created: number;
    resolved: number;
  }>;
  ageBuckets: Array<{
    bucket: string;
    count: number;
  }>;
}

export interface KpiSlaDashboard {
  overallComplianceRate: number;
  breachedCount: number;
  atRiskCount: number;
  nominalCount: number;
  metCount: number;
  avgFirstResponseHours: number;
  avgMttrHours: number;
  byPriority: Array<{
    priority: TicketPriority;
    total: number;
    breached: number;
    atRisk: number;
    nominalOrMet: number;
    complianceRate: number;
    avgMttrHours: number;
  }>;
}

export interface KpiIssuesDashboard {
  byCategory: Array<{
    category: TicketCategory;
    total: number;
    open: number;
    breached: number;
    escalated: number;
  }>;
  byEscalationTier: Array<{
    tier: EscalationTier;
    count: number;
    percentage: number;
  }>;
  topTags: Array<{
    tag: string;
    count: number;
  }>;
}

export interface KpiWorkloadDashboard {
  agents: Array<{
    agentId: string;
    agentName: string;
    tier: EscalationTier;
    department: string;
    activeTickets: number;
    resolvedTickets: number;
    breachedActive: number;
    slaAdherenceRate: number;
    avgMttrHours: number;
  }>;
}

export interface KpiBundle {
  statusDashboard: KpiStatusDashboard;
  slaDashboard: KpiSlaDashboard;
  issuesDashboard: KpiIssuesDashboard;
  workloadDashboard: KpiWorkloadDashboard;
  generatedAt: string;
}

export interface AuthStatusResponse {
  adminClaimed: boolean;
  hasEnvPasscode: boolean;
  storageEngine: 'mongodb' | 'local-json';
  totalTickets: number;
}
