import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import Modal from '../components/Modal';
import {
  AlertStatusBadge,
  IncidentStatusBadge,
  ServiceStatusBadge,
  SeverityBadge,
} from '../components/Badge';
import {
  formatDateTime,
  NEXT_ALLOWED_STATUSES,
  parseLines,
} from '../utils/formatters';

export default function IncidentDetailsPage() {
  const { id } = useParams();
  const { user, isAdmin, isEngineer } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [noteContent, setNoteContent] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  const [statusLoading, setStatusLoading] = useState(false);
  const [assigningId, setAssigningId] = useState(null);
  const [manualAssigneeId, setManualAssigneeId] = useState('');

  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState('');
  const [resolveVerification, setResolveVerification] = useState(null);

  const [pmOpen, setPmOpen] = useState(false);
  const [pmSaving, setPmSaving] = useState(false);
  const [pmError, setPmError] = useState('');
  const [pmForm, setPmForm] = useState({
    summary: '',
    rootCause: '',
    impact: '',
    timeline: '',
    resolution: '',
    preventiveActions: '',
    lessonsLearned: '',
  });

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await api.get(`/incidents/${id}`);
      setData(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load incident details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingSpinner label="Loading incident details..." />;
  if (!data?.incident) {
    return (
      <div className="space-y-4">
        <Link to="/incidents" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Incidents
        </Link>
        <ErrorBanner message={error || 'Incident not found.'} />
      </div>
    );
  }

  const { incident, notes = [], timeline = [], postmortem, recommendations = [], runbooks = [] } = data;
  const isAssignedToMe = incident.assignedTo && String(incident.assignedTo._id) === String(user?._id);
  const canModifyIncident = isAdmin || (isEngineer && isAssignedToMe);
  const nextStatuses = NEXT_ALLOWED_STATUSES[incident.status] || [];
  const canResolve =
    canModifyIncident && !['RESOLVED', 'CLOSED'].includes(incident.status);
  const canCreatePostmortem =
    (isAdmin || isEngineer) &&
    ['RESOLVED', 'CLOSED'].includes(incident.status) &&
    !postmortem;

  const handleStatusChange = async (nextStatus) => {
    setStatusLoading(true);
    setError('');
    setFeedback('');
    try {
      await api.patch(`/incidents/${id}/status`, { status: nextStatus });
      setFeedback(`Status updated to ${nextStatus}.`);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update status.'));
    } finally {
      setStatusLoading(false);
    }
  };

  const handleAssign = async (engineerId) => {
    if (!engineerId) return;
    setAssigningId(engineerId);
    setError('');
    setFeedback('');
    try {
      await api.patch(`/incidents/${id}/assign`, { engineerId });
      setFeedback('Incident assigned successfully.');
      setManualAssigneeId('');
      await load();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to assign engineer.'));
    } finally {
      setAssigningId(null);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setAddingNote(true);
    setError('');
    try {
      await api.post(`/incidents/${id}/notes`, { content: noteContent.trim() });
      setNoteContent('');
      setFeedback('Investigation note added.');
      await load();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to add note.'));
    } finally {
      setAddingNote(false);
    }
  };

  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    setResolveError('');
    setResolveVerification(null);
    setResolving(true);
    try {
      const res = await api.post(`/incidents/${id}/resolve`, {
        resolutionNotes: resolutionNotes.trim(),
      });
      setResolveOpen(false);
      setResolutionNotes('');
      setFeedback(res.data.message || 'Recovery verified and incident resolved.');
      await load();
    } catch (err) {
      const resp = err?.response?.data;
      setResolveError(resp?.message || extractErrorMessage(err, 'Failed to resolve incident.'));
      if (resp?.verification) {
        setResolveVerification(resp.verification);
      }
      await load(); // refresh timeline event for failed verification
    } finally {
      setResolving(false);
    }
  };

  const handleCreatePostmortem = async (e) => {
    e.preventDefault();
    setPmError('');
    setPmSaving(true);
    try {
      await api.post(`/incidents/${id}/postmortem`, {
        ...pmForm,
        preventiveActions: parseLines(pmForm.preventiveActions),
      });
      setPmOpen(false);
      setFeedback('Postmortem report created.');
      await load();
    } catch (err) {
      setPmError(extractErrorMessage(err, 'Failed to create postmortem.'));
    } finally {
      setPmSaving(false);
    }
  };

  const topRec = recommendations[0];

  return (
    <div className="space-y-6">
      <Link
        to="/incidents"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Incidents
      </Link>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {/* Header card */}
      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold text-slate-500">
                {incident.incidentId}
              </span>
              <SeverityBadge severity={incident.severity} />
              <IncidentStatusBadge status={incident.status} />
              {incident.escalated && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-600/20">
                  <AlertOctagon className="h-3.5 w-3.5" /> Escalated
                </span>
              )}
              {incident.recoveryVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  <ShieldCheck className="h-3.5 w-3.5" /> Recovery Verified
                </span>
              )}
            </div>
            <h2 className="text-xl font-semibold text-slate-900">{incident.title}</h2>
            <p className="max-w-3xl text-sm text-slate-600">{incident.description}</p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 pt-1 text-xs text-slate-500">
              <span>
                Service:{' '}
                {incident.service ? (
                  <Link
                    to={`/services/${incident.service._id}`}
                    className="font-medium text-brand-600 hover:underline"
                  >
                    {incident.service.name}
                  </Link>
                ) : (
                  '—'
                )}{' '}
                {incident.service && <ServiceStatusBadge status={incident.service.status} />}
              </span>
              <span>
                Assigned:{' '}
                <strong className="text-slate-800">
                  {incident.assignedTo?.name || 'Unassigned'}
                </strong>
              </span>
              <span>Created: <strong className="text-slate-700">{formatDateTime(incident.createdAt)}</strong></span>
              {incident.acknowledgedAt && (
                <span>Acknowledged: <strong className="text-slate-700">{formatDateTime(incident.acknowledgedAt)}</strong></span>
              )}
              {incident.resolvedAt && (
                <span>Resolved: <strong className="text-emerald-700">{formatDateTime(incident.resolvedAt)}</strong></span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canModifyIncident &&
              nextStatuses.map((statusOption) => (
                <button
                  key={statusOption}
                  type="button"
                  disabled={statusLoading}
                  onClick={() => handleStatusChange(statusOption)}
                  className="btn-secondary text-xs"
                >
                  Mark {statusOption}
                </button>
              ))}
            {canResolve && (
              <button
                type="button"
                onClick={() => {
                  setResolveError('');
                  setResolveVerification(null);
                  setResolveOpen(true);
                }}
                className="btn-primary text-xs"
              >
                <CheckCircle2 className="h-4 w-4" />
                Verify & Resolve
              </button>
            )}
            {canCreatePostmortem && (
              <button
                type="button"
                onClick={() => {
                  setPmError('');
                  setPmForm({
                    summary: `${incident.incidentId}: ${incident.title}`,
                    rootCause: '',
                    impact: `${incident.service?.name || 'Service'} experienced a ${incident.severity} incident.`,
                    timeline: timeline
                      .map((ev) => `${formatDateTime(ev.createdAt)} — ${ev.action}: ${ev.details}`)
                      .join('\n'),
                    resolution: incident.resolutionNotes || '',
                    preventiveActions: '',
                    lessonsLearned: '',
                  });
                  setPmOpen(true);
                }}
                className="btn-secondary text-xs"
              >
                <FileText className="h-4 w-4" />
                Create Postmortem
              </button>
            )}
          </div>
        </div>

        {incident.resolutionNotes && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-xs">
            <p className="font-semibold text-emerald-900">Resolution Notes</p>
            <p className="mt-1 text-emerald-800">{incident.resolutionNotes}</p>
          </div>
        )}
      </div>

      {/* Main two-column layout */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left: Notes + Timeline + Related Alerts */}
        <div className="space-y-6 xl:col-span-2">
          {/* Investigation Notes */}
          <div className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-brand-600" />
              <h3 className="text-sm font-semibold text-slate-900">Investigation Notes</h3>
            </div>

            {(isAdmin || isEngineer) && (
              <form onSubmit={handleAddNote} className="mb-5 space-y-2.5">
                <textarea
                  className="input-field"
                  rows={3}
                  placeholder="Record observations, log findings, hypotheses, or actions taken..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  required
                />
                <div className="flex justify-end">
                  <button type="submit" className="btn-primary text-xs" disabled={addingNote}>
                    {addingNote ? 'Adding...' : 'Add Note'}
                  </button>
                </div>
              </form>
            )}

            {notes.length === 0 ? (
              <p className="rounded-lg bg-slate-50 py-6 text-center text-xs text-slate-500">
                No investigation notes recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {notes.map((note) => (
                  <div key={note._id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {note.author?.name || 'Engineer'}
                        <span className="ml-1.5 font-normal capitalize text-slate-500">
                          ({note.author?.role})
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(note.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{note.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Activity Timeline */}
          <div className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Clock className="h-4 w-4 text-brand-600" />
              <h3 className="text-sm font-semibold text-slate-900">Incident Timeline</h3>
            </div>
            {timeline.length === 0 ? (
              <p className="text-xs text-slate-500">No timeline events yet.</p>
            ) : (
              <ol className="relative ml-2 border-l border-slate-200 pl-5">
                {timeline.map((ev) => (
                  <li key={ev._id} className="mb-5 last:mb-0">
                    <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-brand-600" />
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">{ev.action}</p>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(ev.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">{ev.details}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">Actor: {ev.actorName}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Related Alerts */}
          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Related Alerts ({incident.relatedAlerts?.length || 0})
              </h3>
            </div>
            {!incident.relatedAlerts?.length ? (
              <p className="px-5 py-6 text-center text-xs text-slate-500">
                No alerts attached to this incident.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {incident.relatedAlerts.map((alert) => (
                  <div key={alert._id} className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={alert.severity} />
                      <AlertStatusBadge status={alert.status} />
                      <span className="text-[11px] font-medium text-slate-500">
                        ×{alert.occurrenceCount}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-slate-900">{alert.title}</p>
                    <p className="text-xs text-slate-500">{alert.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Postmortem summary if exists */}
          {postmortem && (
            <div className="card p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-brand-600" />
                  <h3 className="text-sm font-semibold text-slate-900">Postmortem Report</h3>
                </div>
                <Link to="/postmortems" className="text-xs font-medium text-brand-600 hover:underline">
                  View all postmortems
                </Link>
              </div>
              <dl className="space-y-3 text-xs">
                <div>
                  <dt className="font-semibold text-slate-700">Summary</dt>
                  <dd className="mt-0.5 text-slate-600">{postmortem.summary}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-700">Root Cause</dt>
                  <dd className="mt-0.5 text-slate-600">{postmortem.rootCause}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-700">Impact</dt>
                  <dd className="mt-0.5 text-slate-600">{postmortem.impact}</dd>
                </div>
                {postmortem.preventiveActions?.length > 0 && (
                  <div>
                    <dt className="font-semibold text-slate-700">Preventive Actions</dt>
                    <dd className="mt-1 list-disc space-y-1 pl-4 text-slate-600">
                      {postmortem.preventiveActions.map((act, idx) => (
                        <li key={idx}>{act}</li>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </div>

        {/* Right sidebar: Engineer Recommendation & Runbooks */}
        <div className="space-y-6">
          {/* Engineer Recommendation */}
          <div className="card p-5">
            <div className="mb-3 flex items-center gap-2">
              <Award className="h-4 w-4 text-brand-600" />
              <h3 className="text-sm font-semibold text-slate-900">Engineer Recommendation</h3>
            </div>
            <p className="mb-4 text-[11px] text-slate-500">
              Rule-based scoring: Owner (+50), Matching skills (+30), Available (+20), Active
              incidents (−10 each).
            </p>

            {recommendations.length === 0 ? (
              <p className="text-xs text-slate-500">No active engineers available to rank.</p>
            ) : (
              <div className="space-y-3">
                {recommendations.map((rec, idx) => {
                  const isCurrent =
                    incident.assignedTo &&
                    String(incident.assignedTo._id) === String(rec.engineer._id);
                  return (
                    <div
                      key={rec.engineer._id}
                      className={`rounded-lg border p-3 ${
                        idx === 0
                          ? 'border-brand-300 bg-blue-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-semibold text-slate-900">
                              {rec.engineer.name}
                            </p>
                            {idx === 0 && (
                              <span className="rounded bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                Top Pick
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">{rec.engineer.jobTitle || rec.engineer.role}</p>
                        </div>
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">
                          {rec.score}
                        </span>
                      </div>

                      <ul className="mt-2 space-y-0.5 text-[11px] text-slate-600">
                        {rec.reasons.map((r, rIdx) => (
                          <li key={rIdx}>• {r}</li>
                        ))}
                      </ul>

                      {isAdmin && incident.status !== 'CLOSED' && (
                        <button
                          type="button"
                          onClick={() => handleAssign(rec.engineer._id)}
                          disabled={isCurrent || assigningId === rec.engineer._id}
                          className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          {isCurrent
                            ? 'Currently Assigned'
                            : assigningId === rec.engineer._id
                            ? 'Assigning...'
                            : idx === 0 && topRec
                            ? 'Accept Recommendation'
                            : 'Assign Engineer'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {isAdmin && incident.status !== 'CLOSED' && recommendations.length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-4">
                <label className="label-text">Or select manually</label>
                <div className="flex gap-2">
                  <select
                    className="input-field text-xs"
                    value={manualAssigneeId}
                    onChange={(e) => setManualAssigneeId(e.target.value)}
                  >
                    <option value="">Choose engineer...</option>
                    {recommendations.map((rec) => (
                      <option key={rec.engineer._id} value={rec.engineer._id}>
                        {rec.engineer.name} (score {rec.score})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn-secondary shrink-0 text-xs"
                    disabled={!manualAssigneeId || assigningId === manualAssigneeId}
                    onClick={() => handleAssign(manualAssigneeId)}
                  >
                    Assign
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Runbooks */}
          <div className="card p-5">
            <div className="mb-3 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-brand-600" />
              <h3 className="text-sm font-semibold text-slate-900">Relevant Runbooks</h3>
            </div>
            {runbooks.length === 0 ? (
              <p className="text-xs text-slate-500">No runbooks linked to this service.</p>
            ) : (
              <div className="space-y-3">
                {runbooks.map((rb) => (
                  <div key={rb._id} className="rounded-lg border border-slate-200 p-3">
                    <p className="text-xs font-semibold text-slate-900">{rb.title}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{rb.description}</p>
                    {rb.troubleshootingSteps?.length > 0 && (
                      <div className="mt-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Troubleshooting
                        </p>
                        <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px] text-slate-600">
                          {rb.troubleshootingSteps.map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                    {rb.recoveryInstructions?.length > 0 && (
                      <div className="mt-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Recovery
                        </p>
                        <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px] text-slate-600">
                          {rb.recoveryInstructions.map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recovery Verification Resolve Modal */}
      <Modal
        open={resolveOpen}
        onClose={() => setResolveOpen(false)}
        title="Verify Recovery & Resolve Incident"
        subtitle="OpsPilot performs a live health check on the affected service before allowing resolution."
        size="md"
      >
        <form onSubmit={handleResolveSubmit} className="space-y-4">
          <ErrorBanner message={resolveError} onDismiss={() => setResolveError('')} />

          {resolveVerification && (
            <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-900">
              <p className="font-semibold">Latest Recovery Probe Result</p>
              <p className="mt-1">
                Status: <strong>{resolveVerification.status.toUpperCase()}</strong> · HTTP{' '}
                {resolveVerification.statusCode ?? 'N/A'} ·{' '}
                {resolveVerification.responseTime ?? 'N/A'} ms
              </p>
              {resolveVerification.errorMessage && (
                <p className="mt-0.5 text-red-700">{resolveVerification.errorMessage}</p>
              )}
            </div>
          )}

          <div>
            <label className="label-text">Resolution Notes *</label>
            <textarea
              className="input-field"
              rows={4}
              placeholder="Explain what caused the issue and what change restored the service..."
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              minLength={5}
              required
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setResolveOpen(false)}
              className="btn-secondary"
              disabled={resolving}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={resolving}>
              <ShieldCheck className="h-4 w-4" />
              {resolving ? 'Verifying Service...' : 'Run Check & Resolve'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Postmortem Modal */}
      <Modal
        open={pmOpen}
        onClose={() => setPmOpen(false)}
        title={`Create Postmortem — ${incident.incidentId}`}
        subtitle="Document root cause, timeline, and preventive actions."
      >
        <form onSubmit={handleCreatePostmortem} className="space-y-4">
          <ErrorBanner message={pmError} onDismiss={() => setPmError('')} />

          <div>
            <label className="label-text">Incident Summary *</label>
            <textarea
              className="input-field"
              rows={2}
              value={pmForm.summary}
              onChange={(e) => setPmForm({ ...pmForm, summary: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Root Cause *</label>
              <textarea
                className="input-field"
                rows={3}
                value={pmForm.rootCause}
                onChange={(e) => setPmForm({ ...pmForm, rootCause: e.target.value })}
                placeholder="Underlying technical cause..."
                required
              />
            </div>
            <div>
              <label className="label-text">Impact *</label>
              <textarea
                className="input-field"
                rows={3}
                value={pmForm.impact}
                onChange={(e) => setPmForm({ ...pmForm, impact: e.target.value })}
                required
              />
            </div>
          </div>

          <div>
            <label className="label-text">Timeline</label>
            <textarea
              className="input-field font-mono text-xs"
              rows={4}
              value={pmForm.timeline}
              onChange={(e) => setPmForm({ ...pmForm, timeline: e.target.value })}
            />
          </div>

          <div>
            <label className="label-text">Resolution *</label>
            <textarea
              className="input-field"
              rows={2}
              value={pmForm.resolution}
              onChange={(e) => setPmForm({ ...pmForm, resolution: e.target.value })}
              required
            />
          </div>

          <div>
            <label className="label-text">Preventive Actions (one per line)</label>
            <textarea
              className="input-field"
              rows={3}
              value={pmForm.preventiveActions}
              onChange={(e) => setPmForm({ ...pmForm, preventiveActions: e.target.value })}
              placeholder="Add automated latency alert&#10;Improve database connection retry policy"
            />
          </div>

          <div>
            <label className="label-text">Lessons Learned</label>
            <textarea
              className="input-field"
              rows={2}
              value={pmForm.lessonsLearned}
              onChange={(e) => setPmForm({ ...pmForm, lessonsLearned: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button type="button" onClick={() => setPmOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={pmSaving}>
              {pmSaving ? 'Publishing...' : 'Publish Postmortem'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
