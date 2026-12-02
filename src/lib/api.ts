import type {
  AgentSummary,
  AuthStatusResponse,
  KpiBundle,
  SlaPolicy,
  Ticket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserProfile,
  UserRole,
} from '../types/helpdesk';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const api = {
  getAuthStatus: () => requestJson<AuthStatusResponse>('/api/auth/status'),

  claimAdmin: (payload: { name: string; email: string; password: string }) =>
    requestJson<{ user: UserProfile; token: string }>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  registerEmployee: (payload: {
    name: string;
    email: string;
    department: string;
    password: string;
  }) =>
    requestJson<{ user: UserProfile; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email?: string; password: string }) =>
    requestJson<{ user: UserProfile; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getKpis: (token?: string | null) =>
    requestJson<KpiBundle>('/api/kpis', {}, token),

  getTickets: (
    params: {
      search?: string;
      status?: string;
      priority?: string;
      category?: string;
      slaHealth?: string;
      escalationTier?: string;
      assigneeId?: string;
      page?: number;
      limit?: number;
    },
    token?: string | null,
  ) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'All') {
        qs.set(k, String(v));
      }
    });
    return requestJson<{
      tickets: Ticket[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/tickets?${qs.toString()}`, {}, token);
  },

  getTicketById: (id: string, token?: string | null) =>
    requestJson<{ ticket: Ticket }>(`/api/tickets/${encodeURIComponent(id)}`, {}, token),

  createTicket: (
    payload: {
      title: string;
      description: string;
      category: TicketCategory;
      priority: TicketPriority;
      tags: string[];
    },
    token: string,
  ) =>
    requestJson<{ ticket: Ticket }>(
      '/api/tickets',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  assignTicket: (id: string, assigneeId: string, token: string) =>
    requestJson<{ ticket: Ticket }>(
      `/api/tickets/${encodeURIComponent(id)}/assign`,
      { method: 'PATCH', body: JSON.stringify({ assigneeId }) },
      token,
    ),

  updateTicketStatus: (
    id: string,
    payload: { status: TicketStatus; resolutionNotes?: string },
    token: string,
  ) =>
    requestJson<{ ticket: Ticket }>(
      `/api/tickets/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    ),

  escalateTicket: (
    id: string,
    payload: { reason: string; bumpPriority: boolean },
    token: string,
  ) =>
    requestJson<{ ticket: Ticket }>(
      `/api/tickets/${encodeURIComponent(id)}/escalate`,
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  addComment: (
    id: string,
    payload: { body: string; isInternal: boolean },
    token: string,
  ) =>
    requestJson<{ ticket: Ticket }>(
      `/api/tickets/${encodeURIComponent(id)}/comments`,
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  getAgents: () => requestJson<{ agents: AgentSummary[] }>('/api/agents'),

  getSlaPolicies: () => requestJson<{ policies: SlaPolicy[] }>('/api/sla/policies'),

  runSlaSweep: (token: string) =>
    requestJson<{ escalatedCount: number; scannedAt: string }>(
      '/api/sla/sweep',
      { method: 'POST' },
      token,
    ),

  getRbacUsers: (token: string) =>
    requestJson<{ users: UserProfile[] }>('/api/rbac/users', {}, token),

  createRbacUser: (
    payload: {
      name: string;
      email: string;
      role: UserRole;
      department: string;
      tier: string;
      password: string;
    },
    token: string,
  ) =>
    requestJson<{ user: UserProfile }>(
      '/api/rbac/users',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  updateUserRole: (userId: string, role: UserRole, token: string) =>
    requestJson<{ user: UserProfile }>(
      `/api/rbac/users/${encodeURIComponent(userId)}/role`,
      { method: 'PATCH', body: JSON.stringify({ role }) },
      token,
    ),
};
