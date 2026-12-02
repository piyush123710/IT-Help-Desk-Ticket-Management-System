# OpsDesk — IT Help Desk & Ticket Management System

A centralized IT Help Desk & Ticket Management System built with **React.js**, **TypeScript**, **Node.js**, **Express.js**, and **MongoDB** (with automatic local JSON persistence fallback when `MONGODB_URI` is not configured).

Designed to manage **200+ technical support tickets** with real-time **KPI dashboards**, **priority-based SLA tracking & automated escalation**, **9 core REST APIs**, and server-enforced **Role-Based Access Control (RBAC)**.

---

## Key Features

- **Centralized Ticket Queue (224+ Seeded Incidents)**: Searchable, filterable, and paginated data grid across `Network & VPN`, `Cloud & Servers`, `Identity & IAM`, `Endpoint Hardware`, `Enterprise Apps`, and `Security & Phishing`.
- **4 Interactive KPI Dashboards**:
  1. **Ticket Status & Volume Velocity** — Lifecycle breakdown (`Open`, `In Progress`, `Pending`, `Resolved`, `Closed`), 14-day inflow vs. resolution trend chart, and active backlog age buckets.
  2. **SLA Tracking & Compliance** — Overall SLA compliance rate, average First Response Time (FRT), Mean Time to Resolution (MTTR), P1–P4 breakdown, and an automated **SLA Escalation Sweep**.
  3. **Issue Monitoring & Hotspots** — Incident concentration by service domain, escalation tier distribution (`L1` → `Incident Command`), and top recurring root-cause tags.
  4. **Support Engineer Workload & Throughput** — Active ticket load, resolved throughput, active breaches, and SLA adherence per assignee.
- **Priority-Based Escalation & SLA Engine**: Automated response and resolution deadlines per priority (`P1`–`P4`), live SLA countdowns (`Nominal`, `At Risk`, `Breached`, `Met`), manual escalation with optional priority bump, and batch SLA sweeps.
- **Role-Based Access Control (RBAC)**: Four server-verified roles (`employee`, `agent`, `manager`, `admin`) using `scrypt` password hashing and HMAC-SHA256 `Authorization: Bearer` tokens held in memory.
- **Interactive REST API Inspector**: Built-in API reference tab in the UI to inspect and execute live test requests against the running Express backend.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js, Express.js, `tsx`
- **Database**: MongoDB (`mongodb` native driver) with automatic local JSON fallback (`data/helpdesk-db.json`)
- **Security**: `crypto.scryptSync` password hashing, `crypto.timingSafeEqual` verification, HMAC-SHA256 Bearer tokens, strict input/enum validation

---

## Project Structure

```text
├── server.ts                  # Express server, 9 REST APIs, auth routes & Vite middleware
├── server/
│   ├── auth.ts                # scrypt hashing, Bearer token signing/verification, RBAC middleware
│   ├── db.ts                  # MongoDB & local-JSON dual-mode persistence repository
│   ├── kpis.ts                # Aggregation engine for the 4 KPI dashboards
│   ├── seed.ts                # Deterministic generator for 224 realistic IT tickets & staff roster
│   └── sla.ts                 # SLA policy targets, deadline calculation & escalation progression
├── src/
│   ├── App.tsx                # Workspace shell, sidebar navigation, modals & state coordination
│   ├── lib/
│   │   ├── api.ts             # Typed REST API client
│   │   └── format.ts          # Date, SLA countdown & semantic formatting helpers
│   ├── types/
│   │   └── helpdesk.ts        # Shared TypeScript interfaces
│   └── components/
│       ├── KpiDashboards.tsx      # 4 KPI dashboards
│       ├── TicketQueue.tsx        # Searchable/paginated 224+ ticket queue
│       ├── TicketDrawer.tsx       # Ticket details, assignment, resolution, escalation & timeline
│       ├── ReportIncidentModal.tsx# New incident submission form
│       ├── EscalationView.tsx     # SLA policies, active watchlist & sweep trigger
│       ├── RbacView.tsx           # Permission matrix & admin user/role management
│       ├── ApiReferenceView.tsx   # Live REST API documentation & tester
│       └── AuthModal.tsx          # First-run admin claim, sign-in & employee registration
├── .env.example
└── package.json
```

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` if running locally outside AI Studio:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| :--- | :--- | :--- |
| `MONGODB_URI` | Optional | MongoDB connection string. Uses database `opsdesk_helpdesk`. If omitted, data persists locally to `data/helpdesk-db.json`. |
| `ADMIN_PASSCODE` | Optional | Admin passcode for direct admin sign-in. If omitted, use the inline **Claim Admin Account** setup on first launch. |
| `SESSION_SECRET` | Optional | Secret key used to sign Bearer session tokens (defaults to an ephemeral random 32-byte key at startup). |
| `PORT` | Optional | Server port (defaults to `3000`). |

### 3. Run the Application

```bash
# Development (Express + Vite HMR middleware on port 3000)
npm run dev

# Type-check
npm run lint

# Production build
npm run build
```

### 4. First-Run Workspace Setup

1. Open the app at `http://localhost:3000`.
2. Click **Claim Admin Account** (or **Set Up Admin Access** in the sidebar) to create the initial Administrator credentials.
3. Once signed in as Admin, open **Access Control** to provision `agent`, `manager`, or `employee` accounts and manage RBAC roles.

---

## SLA Policy Matrix

| Priority | Classification | First Response | Resolution Target | Auto-Escalate Threshold | Initial Tier |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **P1** | Critical — Service Outage / Security Incident | `1 hr` | `4 hrs` | `75%` elapsed | `L2` |
| **P2** | High — Major Team or System Degradation | `4 hrs` | `12 hrs` | `80%` elapsed | `L1` |
| **P3** | Medium — Single User Workflow Impact | `8 hrs` | `24 hrs` | `85%` elapsed | `L1` |
| **P4** | Low — Standard Request / Inquiry | `24 hrs` | `72 hrs` | `90%` elapsed | `L1` |

Escalation progression: `L1` → `L2` → `L3` → `Incident Command`.

---

## Role-Based Access Control (RBAC)

| Capability | Employee | Support Agent | IT Manager | Administrator |
| :--- | :---: | :---: | :---: | :---: |
| View KPI Dashboards & Ticket Queue | Yes | Yes | Yes | Yes |
| Report New Incidents | Yes | Yes | Yes | Yes |
| Comment & Close/Reopen Own Resolved Tickets | Yes | Yes | Yes | Yes |
| Assign Tickets & Update Lifecycle Status | — | Yes | Yes | Yes |
| Post Internal Engineering Notes | — | Yes | Yes | Yes |
| Escalate Priority & Support Tier | — | Yes | Yes | Yes |
| Run Automated SLA Sweep & View Staff Directory | — | — | Yes | Yes |
| Provision Users & Modify RBAC Roles | — | — | — | Yes |

---

## REST API Reference

### Core 9 REST APIs

| # | Method | Endpoint | Access | Description |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `GET` | `/api/tickets` | Public / Auth | Search, filter (`status`, `priority`, `category`, `slaHealth`, `escalationTier`, `assigneeId`), and paginate tickets. |
| 2 | `POST` | `/api/tickets` | Authenticated | Report a new incident and auto-calculate SLA deadlines. |
| 3 | `GET` | `/api/tickets/:id` | Public / Auth | Retrieve full ticket details, SLA status, comments, and audit history (internal notes stripped for employees/anon). |
| 4 | `PATCH` | `/api/tickets/:id/assign` | Agent, Manager, Admin | Assign or unassign a support engineer and transition `Open` tickets to `In Progress`. |
| 5 | `PATCH` | `/api/tickets/:id/status` | Agent, Manager, Admin (or Owner) | Transition ticket status (`Open`, `In Progress`, `Pending`, `Resolved`, `Closed`) and record resolution notes/MTTR. |
| 6 | `POST` | `/api/tickets/:id/escalate` | Agent, Manager, Admin | Escalate support tier and optionally bump priority with recalculated SLA windows. |
| 7 | `POST` | `/api/tickets/:id/comments` | Authenticated | Post public replies or internal engineering triage notes. |
| 8 | `GET` | `/api/kpis` | Public / Auth | Compute live metrics for all 4 KPI dashboards. |
| 9 | `GET` / `POST` / `PATCH` | `/api/rbac/users`, `/api/rbac/users/:id/role` | Manager (read), Admin (read/write) | List workspace users, provision new accounts, and update RBAC roles. |

### Supporting Auth & SLA Routes

- `GET /api/auth/status` — Check admin claim state, env passcode presence, storage engine, and total ticket count.
- `POST /api/auth/claim-admin` — One-time first-run Administrator bootstrap route.
- `POST /api/auth/register` — Employee self-registration.
- `POST /api/auth/login` — Authenticate with email/password or `ADMIN_PASSCODE`.
- `GET /api/auth/me` — Return the authenticated user profile.
- `GET /api/agents` — List available Support Engineers and Managers for ticket assignment.
- `GET /api/sla/policies` — Return configured P1–P4 SLA policies.
- `POST /api/sla/sweep` — Scan open tickets and auto-escalate breached or at-risk items (`manager` / `admin`).
