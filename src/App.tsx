import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Code2,
  Inbox,
  LogOut,
  Menu,
  Plus,
  Shield,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AgentSummary,
  AuthStatusResponse,
  KpiBundle,
  SlaPolicy,
  Ticket,
  UserProfile,
} from './types/helpdesk';
import { api, ApiError } from './lib/api';
import { getInitials, roleLabel } from './lib/format';
import { KpiDashboards } from './components/KpiDashboards';
import { TicketQueue, type QueueFilters } from './components/TicketQueue';
import { TicketDrawer } from './components/TicketDrawer';
import { ReportIncidentModal } from './components/ReportIncidentModal';
import { EscalationView } from './components/EscalationView';
import { RbacView } from './components/RbacView';
import { ApiReferenceView } from './components/ApiReferenceView';
import { AuthModal } from './components/AuthModal';

type NavView = 'kpis' | 'queue' | 'escalation' | 'rbac' | 'apis';

const INITIAL_FILTERS: QueueFilters = {
  search: '',
  status: 'All',
  priority: 'All',
  category: 'All',
  slaHealth: 'All',
  escalationTier: 'All',
  assigneeId: 'All',
  page: 1,
};

export default function App() {
  const [view, setView] = useState<NavView>('kpis');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Auth & RBAC state kept strictly in React memory (never localStorage)
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Core data state
  const [kpis, setKpis] = useState<KpiBundle | null>(null);
  const [kpisLoading, setKpisLoading] = useState(true);

  const [filters, setFilters] = useState<QueueFilters>(INITIAL_FILTERS);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [ticketsLoading, setTicketsLoading] = useState(true);

  const [urgentTickets, setUrgentTickets] = useState<Ticket[]>([]);
  const [urgentLoading, setUrgentLoading] = useState(false);

  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [policies, setPolicies] = useState<SlaPolicy[]>([]);
  const [rbacUsers, setRbacUsers] = useState<UserProfile[]>([]);
  const [rbacLoading, setRbacLoading] = useState(false);

  // Modals & Drawers
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [sweepBusy, setSweepBusy] = useState(false);
  const [sweepFeedback, setSweepFeedback] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const [statusRes, agentsRes, policiesRes] = await Promise.all([
        api.getAuthStatus(),
        api.getAgents(),
        api.getSlaPolicies(),
      ]);
      setAuthStatus(statusRes);
      setAgents(agentsRes.agents);
      setPolicies(policiesRes.policies);
    } catch {
      // Handled gracefully by individual views
    }
  }, []);

  const loadKpis = useCallback(async () => {
    setKpisLoading(true);
    try {
      const data = await api.getKpis(token);
      setKpis(data);
    } finally {
      setKpisLoading(false);
    }
  }, [token]);

  const loadTickets = useCallback(async () => {
    setTicketsLoading(true);
    try {
      const res = await api.getTickets(
        {
          search: filters.search,
          status: filters.status,
          priority: filters.priority,
          category: filters.category,
          slaHealth: filters.slaHealth,
          escalationTier: filters.escalationTier,
          assigneeId: filters.assigneeId,
          page: filters.page,
          limit: 20,
        },
        token,
      );
      setTickets(res.tickets);
      setPagination(res.pagination);
    } finally {
      setTicketsLoading(false);
    }
  }, [filters, token]);

  const loadUrgentTickets = useCallback(async () => {
    setUrgentLoading(true);
    try {
      const [breachedRes, atRiskRes] = await Promise.all([
        api.getTickets({ slaHealth: 'Breached', limit: 50 }, token),
        api.getTickets({ slaHealth: 'At Risk', limit: 50 }, token),
      ]);
      const combined = [...breachedRes.tickets, ...atRiskRes.tickets].filter(
        (t) => t.status !== 'Resolved' && t.status !== 'Closed',
      );
      setUrgentTickets(combined);
    } finally {
      setUrgentLoading(false);
    }
  }, [token]);

  const loadRbacUsers = useCallback(async () => {
    if (!token || (currentUser?.role !== 'admin' && currentUser?.role !== 'manager')) {
      setRbacUsers([]);
      return;
    }
    setRbacLoading(true);
    try {
      const res = await api.getRbacUsers(token);
      setRbacUsers(res.users);
    } catch {
      setRbacUsers([]);
    } finally {
      setRbacLoading(false);
    }
  }, [token, currentUser]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    loadKpis();
  }, [loadKpis]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (view === 'escalation') {
      loadUrgentTickets();
    } else if (view === 'rbac') {
      loadRbacUsers();
    }
  }, [view, loadUrgentTickets, loadRbacUsers]);

  const refreshAllData = useCallback(async () => {
    await Promise.all([loadKpis(), loadTickets(), loadUrgentTickets(), loadBootstrap()]);
  }, [loadKpis, loadTickets, loadUrgentTickets, loadBootstrap]);

  const handleNavigateQueue = (partial: Partial<QueueFilters>) => {
    setFilters({ ...INITIAL_FILTERS, ...partial, page: 1 });
    setView('queue');
    setMobileNavOpen(false);
  };

  const handleRunSlaSweep = async () => {
    if (!token) {
      setAuthModalOpen(true);
      return;
    }
    setSweepBusy(true);
    setSweepFeedback(null);
    try {
      const res = await api.runSlaSweep(token);
      setSweepFeedback(
        res.escalatedCount > 0
          ? `Escalated ${res.escalatedCount} tickets`
          : 'No new escalations needed',
      );
      await refreshAllData();
    } catch (err) {
      setSweepFeedback(err instanceof ApiError ? err.message : 'SLA sweep failed');
    } finally {
      setSweepBusy(false);
    }
  };

  const handleEscalateDirect = async (ticket: Ticket) => {
    if (!token) {
      setAuthModalOpen(true);
      return;
    }
    try {
      await api.escalateTicket(
        ticket.id,
        { reason: 'Escalated from SLA Watchlist', bumpPriority: true },
        token,
      );
      await refreshAllData();
    } catch {
      setSelectedTicket(ticket);
    }
  };

  const handleSignOut = () => {
    setToken(null);
    setCurrentUser(null);
    setRbacUsers([]);
    setSweepFeedback(null);
  };

  const navItems: Array<{ id: NavView; label: string; icon: typeof BarChart3; meta?: string }> = [
    { id: 'kpis', label: 'KPI Dashboards', icon: BarChart3, meta: '4' },
    {
      id: 'queue',
      label: 'Ticket Queue',
      icon: Inbox,
      meta: kpis ? String(kpis.statusDashboard.totalTickets) : undefined,
    },
    { id: 'escalation', label: 'Escalation & SLA', icon: SlidersHorizontal },
    { id: 'rbac', label: 'Access Control', icon: Shield },
    { id: 'apis', label: 'REST APIs', icon: Code2, meta: '9' },
  ];

  const breadcrumbLabel =
    view === 'kpis'
      ? 'KPI Dashboards'
      : view === 'queue'
        ? 'Ticket Queue'
        : view === 'escalation'
          ? 'Escalation & SLA'
          : view === 'rbac'
            ? 'Access Control (RBAC)'
            : 'REST APIs (9 Endpoints)';

  const needsAdminClaim = Boolean(
    authStatus && !authStatus.adminClaimed && !authStatus.hasEnvPasscode && !currentUser,
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-6 border-b border-slate-200 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              setView('kpis');
              setMobileNavOpen(false);
            }}
            className="text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            OpsDesk
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="p-1.5 text-slate-400 hover:text-slate-700 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.meta && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {item.meta}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Workspace Identity & Auth Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          {currentUser ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-md bg-blue-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {getInitials(currentUser.name)}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {currentUser.name}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {roleLabel(currentUser.role)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-md"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" />
              {needsAdminClaim ? 'Set Up Admin Access' : 'Sign In / Register'}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="p-2 -ml-2 text-slate-500 hover:text-slate-900 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-medium text-slate-700 whitespace-nowrap">IT Help Desk</span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate">{breadcrumbLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!currentUser && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="hidden sm:inline-flex px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
              >
                {needsAdminClaim ? 'Claim Admin' : 'Sign In'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Report Incident
            </button>
          </div>
        </header>

        {/* Inline First-Run Admin Setup Prompt (non-blocking) */}
        {needsAdminClaim && (
          <div className="bg-slate-900 text-slate-100 px-4 sm:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span>
              First-run workspace setup: Claim the primary Administrator account to unlock ticket assignment, SLA sweeps, and RBAC user management.
            </span>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-3 py-1 bg-white text-slate-900 font-medium rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Claim Admin Account
            </button>
          </div>
        )}

        {/* Viewport Container */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {view === 'kpis' && (
            <KpiDashboards
              kpis={kpis}
              loading={kpisLoading}
              userRole={currentUser?.role}
              onNavigateQueue={handleNavigateQueue}
              onRunSlaSweep={handleRunSlaSweep}
              sweepBusy={sweepBusy}
              sweepFeedback={sweepFeedback}
            />
          )}

          {view === 'queue' && (
            <TicketQueue
              tickets={tickets}
              pagination={pagination}
              loading={ticketsLoading}
              filters={filters}
              agents={agents}
              onChangeFilters={(partial) => setFilters((prev) => ({ ...prev, ...partial }))}
              onResetFilters={() => setFilters(INITIAL_FILTERS)}
              onSelectTicket={(t) => setSelectedTicket(t)}
              onOpenReportModal={() => setReportModalOpen(true)}
            />
          )}

          {view === 'escalation' && (
            <EscalationView
              policies={policies}
              urgentTickets={urgentTickets}
              loading={urgentLoading}
              userRole={currentUser?.role}
              sweepBusy={sweepBusy}
              sweepFeedback={sweepFeedback}
              onRunSweep={handleRunSlaSweep}
              onSelectTicket={(t) => setSelectedTicket(t)}
              onEscalateDirect={handleEscalateDirect}
            />
          )}

          {view === 'rbac' && (
            <RbacView
              token={token}
              currentUser={currentUser}
              users={rbacUsers}
              loading={rbacLoading}
              onRefreshUsers={async () => {
                await Promise.all([loadRbacUsers(), loadBootstrap()]);
              }}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          )}

          {view === 'apis' && (
            <ApiReferenceView
              token={token}
              storageEngine={authStatus?.storageEngine || 'local-json'}
            />
          )}
        </main>
      </div>

      {/* Drawers & Modals */}
      <TicketDrawer
        ticket={selectedTicket}
        token={token}
        currentUser={currentUser}
        agents={agents}
        onClose={() => setSelectedTicket(null)}
        onTicketUpdated={async (updated) => {
          setSelectedTicket(updated);
          await refreshAllData();
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <ReportIncidentModal
        open={reportModalOpen}
        token={token}
        currentUser={currentUser}
        policies={policies}
        onClose={() => setReportModalOpen(false)}
        onCreated={async (created) => {
          await refreshAllData();
          setSelectedTicket(created);
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <AuthModal
        open={authModalOpen}
        authStatus={authStatus}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={async (user, newToken) => {
          setCurrentUser(user);
          setToken(newToken);
          await loadBootstrap();
        }}
      />
    </div>
  );
}
