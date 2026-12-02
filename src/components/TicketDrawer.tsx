import { useEffect, useState } from 'react';
import { ArrowUpCircle, Lock, MessageSquare, Send, X } from 'lucide-react';
import type {
  AgentSummary,
  Ticket,
  TicketStatus,
  UserProfile,
} from '../types/helpdesk';
import { api, ApiError } from '../lib/api';
import {
  formatRelativeTime,
  formatSlaCountdown,
  priorityTextClass,
  slaHealthTextClass,
  statusTextClass,
} from '../lib/format';

interface TicketDrawerProps {
  ticket: Ticket | null;
  token: string | null;
  currentUser: UserProfile | null;
  agents: AgentSummary[];
  onClose: () => void;
  onTicketUpdated: (updated: Ticket) => void;
  onOpenAuth: () => void;
}

const ALL_STATUSES: TicketStatus[] = ['Open', 'In Progress', 'Pending', 'Resolved', 'Closed'];

export function TicketDrawer({
  ticket,
  token,
  currentUser,
  agents,
  onClose,
  onTicketUpdated,
  onOpenAuth,
}: TicketDrawerProps) {
  const [tab, setTab] = useState<'comments' | 'audit'>('comments');
  const [detailTicket, setDetailTicket] = useState<Ticket | null>(ticket);
  const [assigneeId, setAssigneeId] = useState<string>(ticket?.assigneeId || 'unassigned');
  const [nextStatus, setNextStatus] = useState<TicketStatus>(ticket?.status || 'Open');
  const [resolutionNotes, setResolutionNotes] = useState<string>(ticket?.resolutionNotes || '');
  const [escalateReason, setEscalateReason] = useState<string>('');
  const [bumpPriority, setBumpPriority] = useState<boolean>(true);
  const [showEscalateBox, setShowEscalateBox] = useState<boolean>(false);
  const [commentBody, setCommentBody] = useState<string>('');
  const [isInternal, setIsInternal] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setDetailTicket(ticket);
    setAssigneeId(ticket?.assigneeId || 'unassigned');
    setNextStatus(ticket?.status || 'Open');
    setResolutionNotes(ticket?.resolutionNotes || '');
    setShowEscalateBox(false);
    setEscalateReason('');
    setCommentBody('');
    setIsInternal(false);
    setError(null);
    setFeedback(null);

    if (ticket) {
      api
        .getTicketById(ticket.id, token)
        .then((res) => setDetailTicket(res.ticket))
        .catch(() => {});
    }
  }, [ticket, token]);

  if (!detailTicket) return null;

  const isStaff =
    currentUser?.role === 'admin' ||
    currentUser?.role === 'manager' ||
    currentUser?.role === 'agent';
  const isOwnerEmployee =
    currentUser?.role === 'employee' && detailTicket.requesterId === currentUser.id;

  const handleAssign = async () => {
    if (!token) return onOpenAuth();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.assignTicket(detailTicket.id, assigneeId, token);
      setDetailTicket(res.ticket);
      onTicketUpdated(res.ticket);
      setFeedback('Assignment updated.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update assignment.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusUpdate = async () => {
    if (!token) return onOpenAuth();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.updateTicketStatus(
        detailTicket.id,
        {
          status: nextStatus,
          resolutionNotes: resolutionNotes.trim() || undefined,
        },
        token,
      );
      setDetailTicket(res.ticket);
      onTicketUpdated(res.ticket);
      setFeedback(`Status updated to ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update status.');
    } finally {
      setBusy(false);
    }
  };

  const handleEscalate = async () => {
    if (!token) return onOpenAuth();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.escalateTicket(
        detailTicket.id,
        {
          reason: escalateReason.trim() || 'Escalated for senior engineering review',
          bumpPriority,
        },
        token,
      );
      setDetailTicket(res.ticket);
      onTicketUpdated(res.ticket);
      setShowEscalateBox(false);
      setEscalateReason('');
      setFeedback(`Escalated to ${res.ticket.escalationTier} (${res.ticket.priority}).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to escalate ticket.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return onOpenAuth();
    if (!commentBody.trim()) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.addComment(
        detailTicket.id,
        { body: commentBody.trim(), isInternal: isStaff ? isInternal : false },
        token,
      );
      setDetailTicket(res.ticket);
      onTicketUpdated(res.ticket);
      setCommentBody('');
      setFeedback('Comment posted.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to post comment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div
        className="w-full max-w-2xl bg-white h-full border-l border-slate-200 flex flex-col shadow-xl"
        role="dialog"
        aria-label={`Ticket ${detailTicket.ticketNumber}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-900">
                {detailTicket.ticketNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span>{detailTicket.category}</span>
              <span aria-hidden="true">·</span>
              <span className={priorityTextClass(detailTicket.priority)}>
                {detailTicket.priority}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-700">{detailTicket.escalationTier}</span>
            </div>
            <h2 className="mt-1.5 text-lg font-semibold text-slate-900 leading-snug">
              {detailTicket.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 shrink-0"
            aria-label="Close ticket drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {error && (
            <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md">
              {error}
            </div>
          )}
          {feedback && (
            <div className="p-3 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md">
              {feedback}
            </div>
          )}

          {/* Key Metadata Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-100 text-xs">
            <div>
              <div className="text-slate-500">Status</div>
              <div className={`mt-1 text-sm ${statusTextClass(detailTicket.status)}`}>
                {detailTicket.status}
              </div>
            </div>
            <div>
              <div className="text-slate-500">SLA Status</div>
              <div className="mt-1">
                <span className={`text-sm ${slaHealthTextClass(detailTicket.slaHealth)}`}>
                  {detailTicket.slaHealth}
                </span>
                <div className="font-mono tabular-nums text-[11px] text-slate-500 mt-0.5">
                  {formatSlaCountdown(detailTicket.slaResolveDueAt, detailTicket.status)}
                </div>
              </div>
            </div>
            <div>
              <div className="text-slate-500">Requester</div>
              <div className="mt-1 text-sm font-medium text-slate-900">
                {detailTicket.requesterName}
              </div>
              <div className="text-[11px] text-slate-500">{detailTicket.requesterDepartment}</div>
            </div>
            <div>
              <div className="text-slate-500">Created</div>
              <div className="mt-1 text-sm font-mono tabular-nums text-slate-900">
                {formatRelativeTime(detailTicket.createdAt)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {detailTicket.escalationCount} escalations
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <h3 className="text-xs font-semibold text-slate-700 mb-2">Incident Description</h3>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {detailTicket.description}
            </p>
            {detailTicket.tags.length > 0 && (
              <div className="mt-3 flex items-center gap-2 text-xs font-mono text-slate-500">
                <span>Tags:</span>
                <span>{detailTicket.tags.join(' · ')}</span>
              </div>
            )}
          </div>

          {detailTicket.resolutionNotes && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs font-semibold text-slate-800">Resolution Summary</div>
              <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                {detailTicket.resolutionNotes}
              </p>
            </div>
          )}

          {/* RBAC Operational Controls */}
          {!currentUser ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-4">
              <div className="text-xs text-slate-600">
                Sign in with your workspace account to assign engineers, update status, escalate SLA, or post replies.
              </div>
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            </div>
          ) : isStaff ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-800">
                  Triage, Assignment & Escalation Controls
                </h3>
                <button
                  type="button"
                  onClick={() => setShowEscalateBox((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 hover:text-amber-800"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                  {showEscalateBox ? 'Cancel Escalation' : 'Escalate Ticket'}
                </button>
              </div>

              {/* Assignment */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <label className="sm:col-span-3 text-xs text-slate-600">Assignee</label>
                <div className="sm:col-span-9 flex items-center gap-2">
                  <select
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-800"
                  >
                    <option value="unassigned">Unassigned (Triage Queue)</option>
                    {agents.map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        {ag.name} — {ag.department} ({ag.tier})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || assigneeId === (detailTicket.assigneeId || 'unassigned')}
                    onClick={handleAssign}
                    className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-40 rounded-md whitespace-nowrap"
                  >
                    Assign
                  </button>
                </div>
              </div>

              {/* Status & Resolution */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                <label className="sm:col-span-3 text-xs text-slate-600 pt-1.5">Status</label>
                <div className="sm:col-span-9 space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as TicketStatus)}
                      className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-800"
                    >
                      {ALL_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleStatusUpdate}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-md whitespace-nowrap"
                    >
                      Save Status
                    </button>
                  </div>
                  {(nextStatus === 'Resolved' || nextStatus === 'Closed') && (
                    <textarea
                      rows={2}
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder="Enter root cause and resolution notes (required to resolve)..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-800"
                    />
                  )}
                </div>
              </div>

              {/* Priority Escalation Form */}
              {showEscalateBox && (
                <div className="pt-3 border-t border-slate-200 space-y-2.5">
                  <div className="text-xs font-medium text-amber-800">
                    Escalate beyond {detailTicket.escalationTier}
                  </div>
                  <input
                    type="text"
                    value={escalateReason}
                    onChange={(e) => setEscalateReason(e.target.value)}
                    placeholder="Reason for priority/tier escalation..."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                  />
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={bumpPriority}
                        onChange={(e) => setBumpPriority(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Also raise priority level ({detailTicket.priority} &rarr; next tier)
                    </label>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleEscalate}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-md"
                    >
                      Confirm Escalation
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2">
              <div className="text-xs text-slate-600">
                Signed in as <span className="font-medium text-slate-900">{currentUser.name}</span> (Employee).
                Assignment and priority escalation are restricted to Support Engineers and IT Managers.
              </div>
              {isOwnerEmployee && detailTicket.status === 'Resolved' && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      if (!token) return;
                      setBusy(true);
                      try {
                        const res = await api.updateTicketStatus(
                          detailTicket.id,
                          { status: 'Closed' },
                          token,
                        );
                        setDetailTicket(res.ticket);
                        onTicketUpdated(res.ticket);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md"
                  >
                    Confirm & Close Ticket
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Timeline Tabs */}
          <div className="pt-2">
            <div className="flex items-center gap-4 border-b border-slate-200">
              <button
                type="button"
                onClick={() => setTab('comments')}
                className={`pb-2.5 text-xs font-medium border-b-2 transition-colors ${
                  tab === 'comments'
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                Discussion ({detailTicket.comments.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('audit')}
                className={`pb-2.5 text-xs font-medium border-b-2 transition-colors ${
                  tab === 'audit'
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                Audit History ({detailTicket.auditLog.length})
              </button>
            </div>

            {tab === 'comments' ? (
              <div className="pt-4 space-y-4">
                {detailTicket.comments.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No comments posted yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {detailTicket.comments.map((c) => (
                      <div
                        key={c.id}
                        className={`p-3.5 rounded-md border ${
                          c.isInternal
                            ? 'bg-amber-50/60 border-amber-200'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-900">{c.authorName}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500 capitalize">{c.authorRole}</span>
                            {c.isInternal && (
                              <span className="inline-flex items-center gap-1 text-amber-800 font-medium">
                                <Lock className="w-3 h-3" />
                                Internal Note
                              </span>
                            )}
                          </div>
                          <span className="font-mono tabular-nums text-slate-400">
                            {formatRelativeTime(c.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                          {c.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {currentUser && (isStaff || isOwnerEmployee) && (
                  <form onSubmit={handleAddComment} className="pt-2 space-y-2.5">
                    <textarea
                      rows={3}
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      placeholder={
                        isInternal
                          ? 'Write an internal engineering note (hidden from employees)...'
                          : 'Write a reply to the incident timeline...'
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                    <div className="flex items-center justify-between">
                      {isStaff ? (
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                          <input
                            type="checkbox"
                            checked={isInternal}
                            onChange={(e) => setIsInternal(e.target.checked)}
                            className="rounded border-slate-300"
                          />
                          Internal engineering note only
                        </label>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                          <MessageSquare className="w-3.5 h-3.5" />
                          Public reply
                        </span>
                      )}
                      <button
                        type="submit"
                        disabled={busy || !commentBody.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-md"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Post Update
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="pt-4 divide-y divide-slate-100">
                {detailTicket.auditLog.map((entry) => (
                  <div key={entry.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                    <div>
                      <div className="font-medium text-slate-900">{entry.action}</div>
                      <div className="text-slate-600 mt-0.5">{entry.detail}</div>
                      <div className="text-slate-400 mt-0.5">
                        By {entry.actorName} ({entry.actorRole})
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                      {formatRelativeTime(entry.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
