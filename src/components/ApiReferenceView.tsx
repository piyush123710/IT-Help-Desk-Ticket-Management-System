import { useState } from 'react';
import { Play } from 'lucide-react';

interface ApiReferenceViewProps {
  token: string | null;
  storageEngine: 'mongodb' | 'local-json';
}

interface EndpointSpec {
  id: number;
  method: 'GET' | 'POST' | 'PATCH' | 'GET / PATCH';
  path: string;
  purpose: string;
  rbac: string;
  testablePath?: string;
}

const NINE_REST_APIS: EndpointSpec[] = [
  {
    id: 1,
    method: 'GET',
    path: '/api/tickets',
    purpose: 'Query, search, filter, and paginate 200+ support tickets with live SLA health evaluation.',
    rbac: 'Public / Authenticated (internal notes stripped for Employee/Anon)',
    testablePath: '/api/tickets?limit=5',
  },
  {
    id: 2,
    method: 'POST',
    path: '/api/tickets',
    purpose: 'Report a new technical incident and compute Priority P1–P4 SLA response & resolution deadlines.',
    rbac: 'Authenticated (Employee, Agent, Manager, Admin)',
  },
  {
    id: 3,
    method: 'GET',
    path: '/api/tickets/:id',
    purpose: 'Fetch full incident details, SLA countdown, discussion comments, and audit history.',
    rbac: 'Public / Authenticated (internal notes restricted to Staff)',
    testablePath: '/api/tickets/tkt-1001',
  },
  {
    id: 4,
    method: 'PATCH',
    path: '/api/tickets/:id/assign',
    purpose: 'Assign or reassign an incident to a Support Engineer and transition Open tickets to In Progress.',
    rbac: 'Support Agent, IT Manager, Admin',
  },
  {
    id: 5,
    method: 'PATCH',
    path: '/api/tickets/:id/status',
    purpose: 'Transition ticket lifecycle status (Open, In Progress, Pending, Resolved, Closed) with MTTR tracking.',
    rbac: 'Support Agent, IT Manager, Admin (Employee may close own resolved ticket)',
  },
  {
    id: 6,
    method: 'POST',
    path: '/api/tickets/:id/escalate',
    purpose: 'Execute priority-based escalation (L1 -> L2 -> L3 -> Incident Command) and optionally bump priority.',
    rbac: 'Support Agent, IT Manager, Admin',
  },
  {
    id: 7,
    method: 'POST',
    path: '/api/tickets/:id/comments',
    purpose: 'Append public replies or internal engineering triage notes to the ticket timeline.',
    rbac: 'Authenticated (Employee restricted to own tickets & public replies)',
  },
  {
    id: 8,
    method: 'GET',
    path: '/api/kpis',
    purpose: 'Aggregate real-time metrics for all 4 KPI dashboards: Ticket Status, SLA Tracking, Issues, and Workload.',
    rbac: 'Public / Authenticated',
    testablePath: '/api/kpis',
  },
  {
    id: 9,
    method: 'GET / PATCH',
    path: '/api/rbac/users & /api/rbac/users/:id/role',
    purpose: 'List workspace accounts, provision staff credentials, and update RBAC role assignments.',
    rbac: 'IT Manager (read), Admin (read/write)',
    testablePath: '/api/rbac/users',
  },
];

export function ApiReferenceView({ token, storageEngine }: ApiReferenceViewProps) {
  const [activeOutput, setActiveOutput] = useState<{
    path: string;
    status: number;
    body: string;
  } | null>(null);
  const [loadingPath, setLoadingPath] = useState<string | null>(null);

  const runLiveTest = async (testPath: string) => {
    setLoadingPath(testPath);
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(testPath, { headers });
      const data = await res.json();
      setActiveOutput({
        path: testPath,
        status: res.status,
        body: JSON.stringify(data, null, 2),
      });
    } catch (err) {
      setActiveOutput({
        path: testPath,
        status: 500,
        body: String(err),
      });
    } finally {
      setLoadingPath(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            REST API Architecture (9 Endpoints)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Express.js endpoints backed by{' '}
            <span className="font-mono font-medium text-slate-900">
              {storageEngine === 'mongodb' ? 'MongoDB' : 'Local JSON Store (MongoDB-compatible)'}
            </span>{' '}
            with RBAC enforcement
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {NINE_REST_APIS.map((ep) => (
            <div key={ep.id} className="p-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-400">
                    {String(ep.id).padStart(2, '0')}.
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      ep.method === 'GET'
                        ? 'text-blue-700'
                        : ep.method === 'POST'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {ep.method}
                  </span>
                  <span className="font-mono text-slate-900 truncate">{ep.path}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{ep.purpose}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Access: <span className="font-medium text-slate-700">{ep.rbac}</span>
                </p>
              </div>

              {ep.testablePath && (
                <button
                  type="button"
                  disabled={loadingPath === ep.testablePath}
                  onClick={() => runLiveTest(ep.testablePath!)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-md whitespace-nowrap shrink-0"
                >
                  <Play className="w-3 h-3" />
                  Test
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="lg:col-span-5 bg-slate-900 text-slate-100 rounded-lg p-5 flex flex-col min-h-[420px]">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-xs">
            <span className="font-mono text-slate-300">
              {activeOutput ? `GET ${activeOutput.path}` : 'Live API Response Inspector'}
            </span>
            {activeOutput && (
              <span
                className={`font-mono font-semibold ${
                  activeOutput.status < 400 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                HTTP {activeOutput.status}
              </span>
            )}
          </div>
          <pre className="mt-3 flex-1 overflow-auto text-[11px] font-mono leading-relaxed text-slate-300 max-h-[540px]">
            {activeOutput
              ? activeOutput.body
              : 'Click "Test" next to any endpoint on the left to inspect live JSON payloads returned by the Express server.'}
          </pre>
        </div>
      </div>
    </div>
  );
}
