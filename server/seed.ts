import type {
  EscalationTier,
  Ticket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserRole,
} from '../src/types/helpdesk.js';
import { computeSlaDeadlines } from './sla.js';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  tier: EscalationTier;
  passwordHash?: string;
  passwordSalt?: string;
  createdAt: string;
}

const SEED_STAFF: Array<Omit<StoredUser, 'createdAt'>> = [
  {
    id: 'usr-agent-1',
    name: 'Maya Nair',
    email: 'maya.nair@opsdesk.local',
    role: 'agent',
    department: 'Network Operations',
    tier: 'L2',
  },
  {
    id: 'usr-agent-2',
    name: 'Arjun Kulkarni',
    email: 'arjun.kulkarni@opsdesk.local',
    role: 'agent',
    department: 'Cloud Infrastructure',
    tier: 'L3',
  },
  {
    id: 'usr-agent-3',
    name: 'Sofia Reyes',
    email: 'sofia.reyes@opsdesk.local',
    role: 'agent',
    department: 'Service Desk',
    tier: 'L1',
  },
  {
    id: 'usr-agent-4',
    name: 'Liam O’Connor',
    email: 'liam.oconnor@opsdesk.local',
    role: 'agent',
    department: 'Identity & Security',
    tier: 'L2',
  },
  {
    id: 'usr-agent-5',
    name: 'Hannah Park',
    email: 'hannah.park@opsdesk.local',
    role: 'agent',
    department: 'Endpoint Engineering',
    tier: 'L1',
  },
  {
    id: 'usr-mgr-1',
    name: 'David Chen',
    email: 'david.chen@opsdesk.local',
    role: 'manager',
    department: 'IT Service Management',
    tier: 'Incident Command',
  },
  {
    id: 'usr-emp-1',
    name: 'Elena Rostova',
    email: 'elena.rostova@opsdesk.local',
    role: 'employee',
    department: 'Finance',
    tier: 'L1',
  },
  {
    id: 'usr-emp-2',
    name: 'Marcus Vance',
    email: 'marcus.vance@opsdesk.local',
    role: 'employee',
    department: 'Product Engineering',
    tier: 'L1',
  },
  {
    id: 'usr-emp-3',
    name: 'Priya Sharma',
    email: 'priya.sharma@opsdesk.local',
    role: 'employee',
    department: 'Legal & Compliance',
    tier: 'L1',
  },
  {
    id: 'usr-emp-4',
    name: 'Noah Lindqvist',
    email: 'noah.lindqvist@opsdesk.local',
    role: 'employee',
    department: 'Customer Success',
    tier: 'L1',
  },
];

interface TemplateEntry {
  category: TicketCategory;
  title: string;
  description: string;
  tags: string[];
  basePriority: TicketPriority;
}

const INCIDENT_TEMPLATES: TemplateEntry[] = [
  {
    category: 'Network & VPN',
    title: 'Split-tunnel VPN handshake timeout on WireGuard gateway eu-west-2',
    description: 'Remote engineering staff on macOS 15.2 report intermittent TLS/UDP packet drops after 15 minutes of tunnel activity.',
    tags: ['vpn', 'wireguard', 'packet-loss'],
    basePriority: 'P1',
  },
  {
    category: 'Network & VPN',
    title: 'Core switch VLAN 40 trunk flapping in Building B Floor 3',
    description: 'Multiple conference room APs and VoIP phones losing DHCP lease renewals every 20 minutes.',
    tags: ['vlan', 'dhcp', 'switch'],
    basePriority: 'P2',
  },
  {
    category: 'Network & VPN',
    title: 'Internal DNS resolution latency spike for *.corp.internal records',
    description: 'Resolver nodes in primary datacenter showing 450ms average lookup latency during morning login surge.',
    tags: ['dns', 'latency', 'core-infra'],
    basePriority: 'P2',
  },
  {
    category: 'Network & VPN',
    title: 'Guest Wi-Fi captive portal certificate renewal warning',
    description: 'Captive portal TLS certificate expires in 4 days; browsers displaying trust chain warning on iOS.',
    tags: ['wifi', 'tls-cert', 'captive-portal'],
    basePriority: 'P3',
  },
  {
    category: 'Cloud & Servers',
    title: 'Kubernetes ingress controller 502 Bad Gateway on staging-api',
    description: 'Readiness probes failing across 3 worker nodes following overnight Envoy proxy memory spike.',
    tags: ['kubernetes', 'ingress', '502-error'],
    basePriority: 'P1',
  },
  {
    category: 'Cloud & Servers',
    title: 'MongoDB replica set secondary node replication lag exceeding 120s',
    description: 'Oplog window utilization climbed to 82% after bulk analytics export job.',
    tags: ['mongodb', 'replication-lag', 'database'],
    basePriority: 'P1',
  },
  {
    category: 'Cloud & Servers',
    title: 'CI/CD build runner disk volume at 94% capacity',
    description: 'Docker layer cache pruning cron job failed with permission denied on /var/lib/docker.',
    tags: ['ci-cd', 'disk-full', 'docker'],
    basePriority: 'P2',
  },
  {
    category: 'Cloud & Servers',
    title: 'Provision read-only S3 bucket IAM policy for quarterly audit logs',
    description: 'Finance compliance team requires time-bound read access to Q4 archived billing exports.',
    tags: ['iam', 'storage', 'audit'],
    basePriority: 'P4',
  },
  {
    category: 'Identity & IAM',
    title: 'Okta SAML assertion mismatch blocking SSO login to Workday',
    description: 'Users in EMEA region receiving AADSTS50011 reply URL mismatch error after IdP metadata rotation.',
    tags: ['sso', 'saml', 'okta'],
    basePriority: 'P1',
  },
  {
    category: 'Identity & IAM',
    title: 'Hardware MFA token re-enrollment required after phone replacement',
    description: 'Employee replaced corporate device and needs FIDO2 passkey reset with identity verification.',
    tags: ['mfa', 'fido2', 'onboarding'],
    basePriority: 'P3',
  },
  {
    category: 'Identity & IAM',
    title: 'Service account API key rotation request for HR payroll sync',
    description: 'Scheduled 90-day credential rotation for automated payroll webhook integration.',
    tags: ['api-key', 'rotation', 'payroll'],
    basePriority: 'P3',
  },
  {
    category: 'Identity & IAM',
    title: 'Elevated RBAC role request for Production Log Viewer group',
    description: 'On-call SRE engineer requires read-only Kibana index access for incident triage.',
    tags: ['rbac', 'access-request', 'sre'],
    basePriority: 'P4',
  },
  {
    category: 'Endpoint Hardware',
    title: 'MacBook Pro M3 kernel panic on Thunderbolt dock wake from sleep',
    description: 'Workstation reboots immediately when reconnecting dual 4K DisplayPort monitors.',
    tags: ['macos', 'dock', 'kernel-panic'],
    basePriority: 'P2',
  },
  {
    category: 'Endpoint Hardware',
    title: 'BitLocker recovery key prompt loop on ThinkPad X1 Carbon',
    description: 'TPM PCR validation failed after unattended BIOS firmware update.',
    tags: ['bitlocker', 'tpm', 'windows'],
    basePriority: 'P2',
  },
  {
    category: 'Endpoint Hardware',
    title: 'Swollen battery replacement dispatch for Finance laptop',
    description: 'Trackpad lifting slightly; asset tagged for urgent hardware swap and safe battery disposal.',
    tags: ['hardware-swap', 'battery', 'warranty'],
    basePriority: 'P2',
  },
  {
    category: 'Endpoint Hardware',
    title: 'New hire workstation kit imaging and MDM enrollment',
    description: 'Prepare standard developer laptop with Jamf MDM profile, CrowdStrike, and encrypted FileVault.',
    tags: ['mdm', 'onboarding', 'provisioning'],
    basePriority: 'P4',
  },
  {
    category: 'Enterprise Apps',
    title: 'ERP invoice approval workflow stalled in Pending Queue',
    description: 'Webhook queue consumer stopped acknowledging messages after NetSuite API rate limit.',
    tags: ['erp', 'webhook', 'rate-limit'],
    basePriority: 'P1',
  },
  {
    category: 'Enterprise Apps',
    title: 'Slack Enterprise Grid DLP bot flagging false-positive CSV exports',
    description: 'Automated regex rule quarantining non-PII product SKU spreadsheets in #ops-analytics.',
    tags: ['slack', 'dlp', 'false-positive'],
    basePriority: 'P3',
  },
  {
    category: 'Enterprise Apps',
    title: 'Jira webhook sync delay to GitHub Enterprise pull requests',
    description: 'Transition triggers taking 8–10 minutes to reflect PR merge status on sprint boards.',
    tags: ['jira', 'github', 'webhook'],
    basePriority: 'P3',
  },
  {
    category: 'Enterprise Apps',
    title: 'Figma organization seat upgrade request for Design Systems',
    description: 'Convert 2 viewer seats to full editor licenses for incoming contractors.',
    tags: ['licensing', 'saas', 'procurement'],
    basePriority: 'P4',
  },
  {
    category: 'Security & Phishing',
    title: 'Targeted credential-harvesting email campaign reported by 6 executives',
    description: 'Spoofed DocuSign domain bypassing DMARC soft-fail; immediate IOC block and mailbox purge required.',
    tags: ['phishing', 'ioc-block', 'secops'],
    basePriority: 'P1',
  },
  {
    category: 'Security & Phishing',
    title: 'EDR alert: anomalous PowerShell encoded command on finance-ws-19',
    description: 'Endpoint agent quarantined child process; analyst verification and host isolation audit needed.',
    tags: ['edr', 'powershell', 'containment'],
    basePriority: 'P1',
  },
  {
    category: 'Security & Phishing',
    title: 'Critical OpenSSL CVE-2026 patch verification on legacy Debian hosts',
    description: 'Vulnerability scanner flagged 14 staging containers requiring base image rebuild.',
    tags: ['cve', 'patching', 'vulnerability'],
    basePriority: 'P2',
  },
  {
    category: 'Security & Phishing',
    title: 'USB mass storage policy exception review for hardware QA bench',
    description: 'Firmware flashing rig requires temporary hardware serial allowlist in Endpoint Security.',
    tags: ['usb-policy', 'exception', 'qa'],
    basePriority: 'P4',
  },
];

const DEPARTMENTS = [
  'Product Engineering',
  'Finance',
  'Customer Success',
  'People Operations',
  'Sales Operations',
  'Legal & Compliance',
  'Data Science',
  'Supply Chain',
];

const REQUESTER_NAMES = [
  'Elena Rostova',
  'Marcus Vance',
  'Priya Sharma',
  'Noah Lindqvist',
  'Claire Bennett',
  'Mateo Alvarez',
  'Kenji Takahashi',
  'Amara Okafor',
  'Lucas Meyer',
  'Zoe Papadopoulos',
  'Daniel Cho',
  'Nadia Mansour',
];

// Simple deterministic PRNG so seeded data is consistent on every fresh boot
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function generateSeedData(nowMs: number = Date.now()): {
  users: StoredUser[];
  tickets: Ticket[];
} {
  const createdBase = new Date(nowMs - 30 * 86400_000).toISOString();
  const users: StoredUser[] = SEED_STAFF.map((u) => ({
    ...u,
    createdAt: createdBase,
  }));

  const agents = users.filter((u) => u.role === 'agent' || u.role === 'manager');
  const rng = createRng(20261202);
  const tickets: Ticket[] = [];
  const totalCount = 224;

  for (let i = 0; i < totalCount; i++) {
    const template = INCIDENT_TEMPLATES[i % INCIDENT_TEMPLATES.length];
    const ticketNum = `INC-${String(1001 + i)}`;
    const id = `tkt-${1001 + i}`;

    // Spread creation over the last 14 days (more recent tickets are open/in-progress)
    const daysAgo = Math.floor(rng() * 14);
    const hoursOffset = Math.floor(rng() * 24);
    const createdMs = nowMs - (daysAgo * 24 + hoursOffset) * 3600_000 - Math.floor(rng() * 3600_000);
    const createdAt = new Date(createdMs).toISOString();

    // Priority adjustment for realistic mix
    const pRoll = rng();
    let priority: TicketPriority = template.basePriority;
    if (pRoll < 0.14) priority = 'P1';
    else if (pRoll < 0.38) priority = 'P2';
    else if (pRoll < 0.78) priority = 'P3';
    else priority = 'P4';

    const { slaResponseDueAt, slaResolveDueAt } = computeSlaDeadlines(priority, createdAt);
    const resolveDueMs = new Date(slaResolveDueAt).getTime();

    // Status distribution: ~155 resolved/closed, ~69 active (Open, In Progress, Pending)
    let status: TicketStatus;
    if (daysAgo >= 3) {
      const r = rng();
      if (r < 0.45) status = 'Closed';
      else if (r < 0.86) status = 'Resolved';
      else if (r < 0.94) status = 'In Progress';
      else if (r < 0.98) status = 'Pending';
      else status = 'Open';
    } else {
      const r = rng();
      if (r < 0.30) status = 'Open';
      else if (r < 0.58) status = 'In Progress';
      else if (r < 0.74) status = 'Pending';
      else status = 'Resolved';
    }

    const isUnassigned = status === 'Open' && rng() < 0.28;
    const assignee = isUnassigned ? null : agents[Math.floor(rng() * agents.length)];

    let escalationTier: EscalationTier = priority === 'P1' ? 'L2' : 'L1';
    let escalationCount = 0;
    if (priority === 'P1' && rng() < 0.45) {
      escalationTier = rng() < 0.4 ? 'Incident Command' : 'L3';
      escalationCount = escalationTier === 'Incident Command' ? 2 : 1;
    } else if (priority === 'P2' && rng() < 0.25) {
      escalationTier = 'L2';
      escalationCount = 1;
    }

    const requesterName = REQUESTER_NAMES[Math.floor(rng() * REQUESTER_NAMES.length)];
    const requesterDept = DEPARTMENTS[Math.floor(rng() * DEPARTMENTS.length)];
    const requesterId = `usr-req-${(i % 12) + 1}`;

    const policyHours = priority === 'P1' ? 4 : priority === 'P2' ? 12 : priority === 'P3' ? 24 : 72;
    const firstResponseDelayMs = Math.floor((0.15 + rng() * 0.6) * (policyHours * 0.25) * 3600_000);
    const firstResponseAt =
      status === 'Open' && isUnassigned
        ? null
        : new Date(Math.min(nowMs, createdMs + firstResponseDelayMs)).toISOString();

    let resolvedAt: string | null = null;
    let resolutionNotes: string | null = null;
    let updatedAt = firstResponseAt || createdAt;

    if (status === 'Resolved' || status === 'Closed') {
      // ~86% meet SLA, ~14% breached SLA before resolution
      const breached = rng() < 0.14;
      const resolveFactor = breached ? 1.08 + rng() * 0.45 : 0.22 + rng() * 0.68;
      const resMs = Math.min(nowMs - 60_000, createdMs + Math.floor(policyHours * resolveFactor * 3600_000));
      resolvedAt = new Date(Math.max(createdMs + 900_000, resMs)).toISOString();
      updatedAt = resolvedAt;
      resolutionNotes =
        'Verified root cause, applied corrective remediation, and confirmed service health metrics returned to baseline.';
    } else if (nowMs > resolveDueMs && escalationCount === 0 && rng() < 0.5) {
      escalationTier = escalationTier === 'L1' ? 'L2' : 'L3';
      escalationCount = 1;
    }

    const suffix = i >= INCIDENT_TEMPLATES.length ? ` (#${Math.floor(i / INCIDENT_TEMPLATES.length) + 1})` : '';
    const auditLog = [
      {
        id: `aud-${id}-1`,
        action: 'Ticket Created',
        actorName: requesterName,
        actorRole: 'employee',
        detail: `Submitted ${priority} incident under ${template.category}`,
        timestamp: createdAt,
      },
    ];

    if (assignee) {
      auditLog.push({
        id: `aud-${id}-2`,
        action: 'Assigned',
        actorName: 'Auto-Router',
        actorRole: 'system',
        detail: `Routed to ${assignee.name} (${assignee.tier})`,
        timestamp: firstResponseAt || createdAt,
      });
    }

    if (escalationCount > 0) {
      auditLog.push({
        id: `aud-${id}-3`,
        action: 'Escalated',
        actorName: 'SLA Escalation Engine',
        actorRole: 'system',
        detail: `Escalated to ${escalationTier} due to ${priority} SLA threshold`,
        timestamp: new Date(Math.min(nowMs, createdMs + 7200_000)).toISOString(),
      });
    }

    if (resolvedAt) {
      auditLog.push({
        id: `aud-${id}-4`,
        action: status,
        actorName: assignee?.name || 'David Chen',
        actorRole: assignee?.role || 'manager',
        detail: resolutionNotes || 'Incident resolved',
        timestamp: resolvedAt,
      });
    }

    tickets.push({
      id,
      ticketNumber: ticketNum,
      title: `${template.title}${suffix}`,
      description: template.description,
      category: template.category,
      priority,
      status,
      escalationTier,
      escalationCount,
      requesterId,
      requesterName,
      requesterDepartment: requesterDept,
      assigneeId: assignee ? assignee.id : null,
      assigneeName: assignee ? assignee.name : null,
      tags: template.tags,
      createdAt,
      updatedAt,
      firstResponseAt,
      resolvedAt,
      slaResponseDueAt,
      slaResolveDueAt,
      resolutionNotes,
      comments: assignee
        ? [
            {
              id: `cmt-${id}-1`,
              authorId: assignee.id,
              authorName: assignee.name,
              authorRole: assignee.role,
              body: 'Initial triage completed; inspecting telemetry logs and reproducing scope.',
              isInternal: false,
              createdAt: firstResponseAt || createdAt,
            },
          ]
        : [],
      auditLog,
    });
  }

  // Sort newest first
  tickets.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return { users, tickets };
}
