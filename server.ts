import 'dotenv/config';
import crypto from 'crypto';
import path from 'path';
import express, { type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  EscalationTier,
  Ticket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserRole,
} from './src/types/helpdesk.js';
import { HelpDeskStore } from './server/db.js';
import {
  hashPassword,
  optionalAuth,
  requireAuth,
  requireRole,
  signAuthToken,
  verifyConstantTimePasscode,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.js';
import { computeKpiBundle } from './server/kpis.js';
import {
  SLA_POLICIES,
  computeSlaDeadlines,
  evaluateTicketSla,
  nextEscalationTier,
  nextHigherPriority,
} from './server/sla.js';

const PORT = Number(process.env.PORT) || 3000;

const VALID_PRIORITIES: TicketPriority[] = ['P1', 'P2', 'P3', 'P4'];
const VALID_STATUSES: TicketStatus[] = ['Open', 'In Progress', 'Pending', 'Resolved', 'Closed'];
const VALID_CATEGORIES: TicketCategory[] = [
  'Network & VPN',
  'Cloud & Servers',
  'Identity & IAM',
  'Endpoint Hardware',
  'Enterprise Apps',
  'Security & Phishing',
];
const VALID_ROLES: UserRole[] = ['admin', 'manager', 'agent', 'employee'];
const VALID_TIERS: EscalationTier[] = ['L1', 'L2', 'L3', 'Incident Command'];

function asSafeString(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeTicketForViewer(ticket: Ticket, role?: UserRole): Ticket {
  const sla = evaluateTicketSla(ticket);
  const canSeeInternal = role === 'admin' || role === 'manager' || role === 'agent';
  return {
    ...ticket,
    comments: canSeeInternal
      ? ticket.comments
      : ticket.comments.filter((c) => !c.isInternal),
    slaHealth: sla.slaHealth,
    slaElapsedPercent: sla.slaElapsedPercent,
  };
}

async function startServer() {
  const store = new HelpDeskStore();
  await store.init();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // ---- Auth & Workspace Setup Endpoints ----

  app.get('/api/auth/status', async (_req, res: Response) => {
    const adminClaimed = await store.hasClaimedAdmin();
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const tickets = await store.getAllTickets();
    res.json({
      adminClaimed,
      hasEnvPasscode,
      storageEngine: store.getStorageEngine(),
      totalTickets: tickets.length,
    });
  });

  app.post('/api/auth/claim-admin', async (req, res: Response) => {
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const alreadyClaimed = await store.hasClaimedAdmin();
    if (hasEnvPasscode || alreadyClaimed) {
      res.status(409).json({
        error: 'Admin access has already been claimed or configured via environment passcode.',
      });
      return;
    }

    const name = asSafeString(req.body?.name, 80);
    const email = asSafeString(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || !email || !email.includes('@') || password.length < 8) {
      res.status(400).json({
        error: 'Provide a valid name, email address, and password (at least 8 characters).',
      });
      return;
    }

    const existing = await store.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const created = await store.createUser({
      id: `usr-admin-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role: 'admin',
      department: 'IT Administration',
      tier: 'Incident Command',
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
    });

    const token = signAuthToken(created);
    res.status(201).json({ user: created, token });
  });

  app.post('/api/auth/register', async (req, res: Response) => {
    const name = asSafeString(req.body?.name, 80);
    const email = asSafeString(req.body?.email, 120).toLowerCase();
    const department = asSafeString(req.body?.department, 80) || 'General Operations';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || !email || !email.includes('@') || password.length < 8) {
      res.status(400).json({
        error: 'Provide a valid name, email address, and password (at least 8 characters).',
      });
      return;
    }

    const existing = await store.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const created = await store.createUser({
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role: 'employee',
      department,
      tier: 'L1',
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
    });

    const token = signAuthToken(created);
    res.status(201).json({ user: created, token });
  });

  app.post('/api/auth/login', async (req, res: Response) => {
    const email = asSafeString(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (!password) {
      res.status(400).json({ error: 'Password or passcode is required.' });
      return;
    }

    // Support ADMIN_PASSCODE environment login if configured
    if (envPasscode && (!email || email === 'admin@opsdesk.local')) {
      if (verifyConstantTimePasscode(password, envPasscode)) {
        const adminProfile = {
          id: 'usr-env-admin',
          name: 'Workspace Administrator',
          email: 'admin@opsdesk.local',
          role: 'admin' as UserRole,
          department: 'IT Administration',
          tier: 'Incident Command' as EscalationTier,
          createdAt: new Date().toISOString(),
        };
        const token = signAuthToken(adminProfile);
        res.json({ user: adminProfile, token });
        return;
      }
    }

    if (!email) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = await store.findUserByEmail(email);
    if (!user || !user.passwordHash || !user.passwordSalt) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (!verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const safeProfile = store.toSafeProfile(user);
    const token = signAuthToken(safeProfile);
    res.json({ user: safeProfile, token });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  // ---- SLA Policies & Automated Escalation Sweep ----

  app.get('/api/sla/policies', (_req, res: Response) => {
    res.json({ policies: Object.values(SLA_POLICIES) });
  });

  app.get('/api/agents', async (_req, res: Response) => {
    const users = await store.getAllUsers();
    const agents = users
      .filter((u) => u.role === 'agent' || u.role === 'manager' || u.role === 'admin')
      .map((u) => ({
        id: u.id,
        name: u.name,
        role: u.role,
        department: u.department,
        tier: u.tier || 'L1',
      }));
    res.json({ agents });
  });

  // ---- 9 Core REST APIs ----

  // API 1: GET /api/tickets — Search, filter, sort & paginate 200+ tickets
  app.get('/api/tickets', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
    const search = asSafeString(req.query.search, 120).toLowerCase();
    const status = asSafeString(req.query.status, 30);
    const priority = asSafeString(req.query.priority, 10);
    const category = asSafeString(req.query.category, 60);
    const slaHealth = asSafeString(req.query.slaHealth, 20);
    const escalationTier = asSafeString(req.query.escalationTier, 30);
    const assigneeId = asSafeString(req.query.assigneeId, 60);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(5, Number(req.query.limit) || 20));

    const allTickets = await store.getAllTickets();
    const viewerRole = req.authUser?.role;
    const enriched = allTickets.map((t) => sanitizeTicketForViewer(t, viewerRole));

    const filtered = enriched.filter((t) => {
      if (status && status !== 'All' && t.status !== status) return false;
      if (priority && priority !== 'All' && t.priority !== priority) return false;
      if (category && category !== 'All' && t.category !== category) return false;
      if (slaHealth && slaHealth !== 'All' && t.slaHealth !== slaHealth) return false;
      if (escalationTier && escalationTier !== 'All' && t.escalationTier !== escalationTier) return false;
      if (assigneeId === 'unassigned' && t.assigneeId !== null) return false;
      if (assigneeId && assigneeId !== 'All' && assigneeId !== 'unassigned' && t.assigneeId !== assigneeId) {
        return false;
      }
      if (search) {
        const hay = `${t.ticketNumber} ${t.title} ${t.description} ${t.requesterName} ${t.assigneeName || ''} ${t.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    const items = filtered.slice(start, start + limit);

    res.json({
      tickets: items,
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages,
      },
    });
  });

  // API 2: POST /api/tickets — Incident reporting with SLA calculation
  app.post('/api/tickets', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const title = asSafeString(req.body?.title, 180);
    const description = asSafeString(req.body?.description, 2000);
    const category = asSafeString(req.body?.category, 60) as TicketCategory;
    const priority = asSafeString(req.body?.priority, 10) as TicketPriority;
    const rawTags = Array.isArray(req.body?.tags) ? req.body.tags : [];
    const tags = rawTags
      .filter((item: unknown): item is string => typeof item === 'string')
      .map((s: string) => s.trim().toLowerCase().slice(0, 32))
      .filter(Boolean)
      .slice(0, 6);

    if (!title || title.length < 5) {
      res.status(400).json({ error: 'Incident title must be at least 5 characters.' });
      return;
    }
    if (!description || description.length < 10) {
      res.status(400).json({ error: 'Incident description must be at least 10 characters.' });
      return;
    }
    if (!VALID_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Invalid ticket category.' });
      return;
    }
    if (!VALID_PRIORITIES.includes(priority)) {
      res.status(400).json({ error: 'Invalid ticket priority.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const ticketNumber = await store.getNextTicketNumber();
    const { slaResponseDueAt, slaResolveDueAt } = computeSlaDeadlines(priority, nowIso);
    const defaultTier = SLA_POLICIES[priority].defaultTier;
    const actor = req.authUser!;

    const newTicket: Ticket = {
      id: `tkt-${crypto.randomUUID().slice(0, 8)}`,
      ticketNumber,
      title,
      description,
      category,
      priority,
      status: 'Open',
      escalationTier: defaultTier,
      escalationCount: 0,
      requesterId: actor.sub,
      requesterName: actor.name,
      requesterDepartment: actor.department,
      assigneeId: null,
      assigneeName: null,
      tags: tags.length > 0 ? tags : [category.toLowerCase().split(' ')[0]],
      createdAt: nowIso,
      updatedAt: nowIso,
      firstResponseAt: null,
      resolvedAt: null,
      slaResponseDueAt,
      slaResolveDueAt,
      resolutionNotes: null,
      comments: [],
      auditLog: [
        {
          id: `aud-${crypto.randomUUID().slice(0, 8)}`,
          action: 'Ticket Created',
          actorName: actor.name,
          actorRole: actor.role,
          detail: `Logged ${priority} incident under ${category} (SLA resolve window: ${SLA_POLICIES[priority].resolutionHours}h)`,
          timestamp: nowIso,
        },
      ],
    };

    await store.createTicket(newTicket);
    res.status(201).json({ ticket: sanitizeTicketForViewer(newTicket, actor.role) });
  });

  // API 3: GET /api/tickets/:id — Retrieve single ticket & timeline
  app.get('/api/tickets/:id', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
    const id = asSafeString(req.params.id, 64);
    const ticket = await store.getTicketById(id);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    res.json({ ticket: sanitizeTicketForViewer(ticket, req.authUser?.role) });
  });

  // API 4: PATCH /api/tickets/:id/assign — Ticket assignment & team routing
  app.patch(
    '/api/tickets/:id/assign',
    requireAuth,
    requireRole(['agent', 'manager', 'admin']),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = asSafeString(req.params.id, 64);
      const assigneeId = asSafeString(req.body?.assigneeId, 64);
      const ticket = await store.getTicketById(id);
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      let assigneeName: string | null = null;
      let resolvedAssigneeId: string | null = null;
      if (assigneeId && assigneeId !== 'unassigned') {
        const target = await store.findUserById(assigneeId);
        if (!target || (target.role !== 'agent' && target.role !== 'manager' && target.role !== 'admin')) {
          res.status(400).json({ error: 'Assignee must be a valid support engineer, manager, or admin.' });
          return;
        }
        resolvedAssigneeId = target.id;
        assigneeName = target.name;
      }

      const nowIso = new Date().toISOString();
      const actor = req.authUser!;
      const updated: Ticket = {
        ...ticket,
        assigneeId: resolvedAssigneeId,
        assigneeName,
        status: ticket.status === 'Open' && resolvedAssigneeId ? 'In Progress' : ticket.status,
        firstResponseAt: ticket.firstResponseAt || nowIso,
        updatedAt: nowIso,
        auditLog: [
          ...ticket.auditLog,
          {
            id: `aud-${crypto.randomUUID().slice(0, 8)}`,
            action: resolvedAssigneeId ? 'Assigned' : 'Unassigned',
            actorName: actor.name,
            actorRole: actor.role,
            detail: resolvedAssigneeId
              ? `Assigned ticket to ${assigneeName}`
              : 'Returned ticket to unassigned triage queue',
            timestamp: nowIso,
          },
        ],
      };

      await store.saveTicket(updated);
      res.json({ ticket: sanitizeTicketForViewer(updated, actor.role) });
    },
  );

  // API 5: PATCH /api/tickets/:id/status — Ticket resolution & lifecycle status transition
  app.patch(
    '/api/tickets/:id/status',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = asSafeString(req.params.id, 64);
      const newStatus = asSafeString(req.body?.status, 30) as TicketStatus;
      const resolutionNotes = asSafeString(req.body?.resolutionNotes, 1500);

      if (!VALID_STATUSES.includes(newStatus)) {
        res.status(400).json({ error: 'Invalid status transition.' });
        return;
      }

      const ticket = await store.getTicketById(id);
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      const actor = req.authUser!;
      if (actor.role === 'employee') {
        const isOwner = ticket.requesterId === actor.sub;
        const allowedEmployeeTransition =
          (ticket.status === 'Resolved' && (newStatus === 'Closed' || newStatus === 'Open'));
        if (!isOwner || !allowedEmployeeTransition) {
          res.status(403).json({
            error: 'Employees can only confirm closure or reopen their own resolved tickets.',
          });
          return;
        }
      }

      if ((newStatus === 'Resolved' || newStatus === 'Closed') && !resolutionNotes && !ticket.resolutionNotes) {
        res.status(400).json({ error: 'Resolution notes are required when resolving or closing a ticket.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const isClosing = newStatus === 'Resolved' || newStatus === 'Closed';
      const updated: Ticket = {
        ...ticket,
        status: newStatus,
        firstResponseAt: ticket.firstResponseAt || nowIso,
        resolvedAt: isClosing ? ticket.resolvedAt || nowIso : null,
        resolutionNotes: resolutionNotes || ticket.resolutionNotes,
        updatedAt: nowIso,
        auditLog: [
          ...ticket.auditLog,
          {
            id: `aud-${crypto.randomUUID().slice(0, 8)}`,
            action: `Status -> ${newStatus}`,
            actorName: actor.name,
            actorRole: actor.role,
            detail: resolutionNotes
              ? `Marked ${newStatus}: ${resolutionNotes}`
              : `Transitioned ticket status from ${ticket.status} to ${newStatus}`,
            timestamp: nowIso,
          },
        ],
      };

      await store.saveTicket(updated);
      res.json({ ticket: sanitizeTicketForViewer(updated, actor.role) });
    },
  );

  // API 6: POST /api/tickets/:id/escalate — Priority-based SLA escalation
  app.post(
    '/api/tickets/:id/escalate',
    requireAuth,
    requireRole(['agent', 'manager', 'admin']),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = asSafeString(req.params.id, 64);
      const reason = asSafeString(req.body?.reason, 500) || 'Manual priority escalation triggered';
      const bumpPriority = Boolean(req.body?.bumpPriority);

      const ticket = await store.getTicketById(id);
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      const targetTier = nextEscalationTier(ticket.escalationTier);
      const targetPriority = bumpPriority ? nextHigherPriority(ticket.priority) : ticket.priority;

      let slaDeadlines = {
        slaResponseDueAt: ticket.slaResponseDueAt,
        slaResolveDueAt: ticket.slaResolveDueAt,
      };
      if (targetPriority !== ticket.priority) {
        slaDeadlines = computeSlaDeadlines(targetPriority, ticket.createdAt);
      }

      const nowIso = new Date().toISOString();
      const actor = req.authUser!;
      const updated: Ticket = {
        ...ticket,
        priority: targetPriority,
        escalationTier: targetTier,
        escalationCount: ticket.escalationCount + 1,
        slaResponseDueAt: slaDeadlines.slaResponseDueAt,
        slaResolveDueAt: slaDeadlines.slaResolveDueAt,
        updatedAt: nowIso,
        auditLog: [
          ...ticket.auditLog,
          {
            id: `aud-${crypto.randomUUID().slice(0, 8)}`,
            action: 'Escalated',
            actorName: actor.name,
            actorRole: actor.role,
            detail: `Escalated to ${targetTier}${targetPriority !== ticket.priority ? ` & priority raised to ${targetPriority}` : ''} — ${reason}`,
            timestamp: nowIso,
          },
        ],
      };

      await store.saveTicket(updated);
      res.json({ ticket: sanitizeTicketForViewer(updated, actor.role) });
    },
  );

  // API 7: POST /api/tickets/:id/comments — Add public reply or internal note
  app.post(
    '/api/tickets/:id/comments',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = asSafeString(req.params.id, 64);
      const body = asSafeString(req.body?.body, 2000);
      const requestedInternal = Boolean(req.body?.isInternal);

      if (!body) {
        res.status(400).json({ error: 'Comment text cannot be empty.' });
        return;
      }

      const ticket = await store.getTicketById(id);
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      const actor = req.authUser!;
      if (actor.role === 'employee') {
        if (ticket.requesterId !== actor.sub) {
          res.status(403).json({ error: 'Employees may only comment on tickets they reported.' });
          return;
        }
        if (requestedInternal) {
          res.status(403).json({ error: 'Employees cannot create internal engineering notes.' });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const isInternal = actor.role === 'employee' ? false : requestedInternal;
      const updated: Ticket = {
        ...ticket,
        firstResponseAt: ticket.firstResponseAt || (actor.role !== 'employee' ? nowIso : null),
        updatedAt: nowIso,
        comments: [
          ...ticket.comments,
          {
            id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
            authorId: actor.sub,
            authorName: actor.name,
            authorRole: actor.role,
            body,
            isInternal,
            createdAt: nowIso,
          },
        ],
        auditLog: [
          ...ticket.auditLog,
          {
            id: `aud-${crypto.randomUUID().slice(0, 8)}`,
            action: isInternal ? 'Internal Note' : 'Comment Added',
            actorName: actor.name,
            actorRole: actor.role,
            detail: isInternal ? 'Added internal engineering triage note' : 'Posted reply to requester timeline',
            timestamp: nowIso,
          },
        ],
      };

      await store.saveTicket(updated);
      res.status(201).json({ ticket: sanitizeTicketForViewer(updated, actor.role) });
    },
  );

  // API 8: GET /api/kpis — Compute all 4 KPI Dashboards (Status, SLA, Issues, Workload)
  app.get('/api/kpis', async (_req, res: Response) => {
    const [tickets, users] = await Promise.all([store.getAllTickets(), store.getAllUsers()]);
    const bundle = computeKpiBundle(tickets, users);
    res.json(bundle);
  });

  // API 9: RBAC User & Role Management (/api/rbac/users & /api/rbac/users/:id/role)
  app.get(
    '/api/rbac/users',
    requireAuth,
    requireRole(['admin', 'manager']),
    async (_req, res: Response) => {
      const users = await store.getAllUsers();
      res.json({ users: users.map((u) => store.toSafeProfile(u)) });
    },
  );

  app.post(
    '/api/rbac/users',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthenticatedRequest, res: Response) => {
      const name = asSafeString(req.body?.name, 80);
      const email = asSafeString(req.body?.email, 120).toLowerCase();
      const role = asSafeString(req.body?.role, 20) as UserRole;
      const department = asSafeString(req.body?.department, 80) || 'IT Support';
      const tier = (asSafeString(req.body?.tier, 30) || 'L1') as EscalationTier;
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!name || !email || !email.includes('@') || !VALID_ROLES.includes(role) || password.length < 8) {
        res.status(400).json({
          error: 'Valid name, email, role, and password (min 8 chars) are required.',
        });
        return;
      }
      if (!VALID_TIERS.includes(tier)) {
        res.status(400).json({ error: 'Invalid support tier.' });
        return;
      }

      const existing = await store.findUserByEmail(email);
      if (existing) {
        res.status(409).json({ error: 'User with this email already exists.' });
        return;
      }

      const { hash, salt } = hashPassword(password);
      const created = await store.createUser({
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name,
        email,
        role,
        department,
        tier,
        passwordHash: hash,
        passwordSalt: salt,
        createdAt: new Date().toISOString(),
      });

      res.status(201).json({ user: created });
    },
  );

  app.patch(
    '/api/rbac/users/:id/role',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = asSafeString(req.params.id, 64);
      const role = asSafeString(req.body?.role, 20) as UserRole;
      if (!VALID_ROLES.includes(role)) {
        res.status(400).json({ error: 'Invalid RBAC role.' });
        return;
      }
      if (id === req.authUser?.sub && role !== 'admin') {
        res.status(400).json({ error: 'Admins cannot demote their own active admin session.' });
        return;
      }

      const updated = await store.updateUserRole(id, role);
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ user: updated });
    },
  );

  // Automated Priority-Based SLA Escalation Sweep
  app.post(
    '/api/sla/sweep',
    requireAuth,
    requireRole(['manager', 'admin']),
    async (req: AuthenticatedRequest, res: Response) => {
      const tickets = await store.getAllTickets();
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const actor = req.authUser!;
      let escalatedCount = 0;

      for (const t of tickets) {
        if (t.status === 'Resolved' || t.status === 'Closed') continue;
        const { slaHealth } = evaluateTicketSla(t, nowMs);
        if ((slaHealth === 'Breached' || slaHealth === 'At Risk') && t.escalationTier !== 'Incident Command') {
          const targetTier = nextEscalationTier(t.escalationTier);
          const targetPriority = slaHealth === 'Breached' ? nextHigherPriority(t.priority) : t.priority;
          const updated: Ticket = {
            ...t,
            priority: targetPriority,
            escalationTier: targetTier,
            escalationCount: t.escalationCount + 1,
            updatedAt: nowIso,
            auditLog: [
              ...t.auditLog,
              {
                id: `aud-${crypto.randomUUID().slice(0, 8)}`,
                action: 'Auto-Escalated (SLA Sweep)',
                actorName: actor.name,
                actorRole: actor.role,
                detail: `SLA ${slaHealth}: escalated to ${targetTier}${targetPriority !== t.priority ? ` and priority raised to ${targetPriority}` : ''}`,
                timestamp: nowIso,
              },
            ],
          };
          await store.saveTicket(updated);
          escalatedCount += 1;
        }
      }

      res.json({
        escalatedCount,
        scannedAt: nowIso,
      });
    },
  );

  // ---- Frontend Vite / Static Integration ----

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[OpsDesk] Server running on http://localhost:${PORT} (${store.getStorageEngine()})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start OpsDesk server:', err);
  process.exit(1);
});
