import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertOctagon, Plus, Search } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import useDebounce from '../hooks/useDebounce';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import { IncidentStatusBadge, SeverityBadge } from '../components/Badge';
import { formatRelativeTime } from '../utils/formatters';

export default function IncidentsPage() {
  const { isAdmin, isEngineer } = useAuth();
  const [incidents, setIncidents] = useState([]);
  const [services, setServices] = useState([]);
  const [engineers, setEngineers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [assignedTo, setAssignedTo] = useState(isEngineer ? 'me' : '');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 300);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    title: '',
    description: '',
    service: '',
    severity: 'P2',
    assignedTo: '',
  });

  const fetchIncidents = useCallback(async () => {
    setError('');
    try {
      const params = { page, limit: 20 };
      if (debouncedSearch) params.search = debouncedSearch;
      if (status) params.status = status;
      if (severity) params.severity = severity;
      if (assignedTo) params.assignedTo = assignedTo;
      const { data } = await api.get('/incidents', { params });
      setIncidents(data.data || []);
      setPagination(data.pagination || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load incidents.'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, status, severity, assignedTo]);

  useEffect(() => {
    fetchIncidents();
  }, [fetchIncidents]);

  useEffect(() => {
    api.get('/services').then((res) => setServices(res.data.data || [])).catch(() => {});
    api
      .get('/users', { params: { active: 'true' } })
      .then((res) =>
        setEngineers((res.data.data || []).filter((u) => ['engineer', 'admin'].includes(u.role)))
      )
      .catch(() => {});
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await api.post('/incidents', {
        ...form,
        assignedTo: form.assignedTo || null,
      });
      setCreateOpen(false);
      setForm({ title: '', description: '', service: '', severity: 'P2', assignedTo: '' });
      fetchIncidents();
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to create incident.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Incidents</h2>
          <p className="text-xs text-slate-500">
            Lifecycle: OPEN → ACKNOWLEDGED → INVESTIGATING → MITIGATED → RESOLVED → CLOSED
          </p>
        </div>
        {isAdmin && (
          <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            Create Incident
          </button>
        )}
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="card flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            className="input-field pl-9"
            placeholder="Search incident ID, title, or description..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </div>
        <select
          className="input-field w-auto"
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
        >
          <option value="">All statuses</option>
          <option value="active">Active (Open–Mitigated)</option>
          <option value="OPEN">OPEN</option>
          <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
          <option value="INVESTIGATING">INVESTIGATING</option>
          <option value="MITIGATED">MITIGATED</option>
          <option value="RESOLVED">RESOLVED</option>
          <option value="CLOSED">CLOSED</option>
        </select>
        <select
          className="input-field w-auto"
          value={severity}
          onChange={(e) => {
            setPage(1);
            setSeverity(e.target.value);
          }}
        >
          <option value="">All severities</option>
          <option value="P1">P1</option>
          <option value="P2">P2</option>
          <option value="P3">P3</option>
          <option value="P4">P4</option>
        </select>
        <select
          className="input-field w-auto"
          value={assignedTo}
          onChange={(e) => {
            setPage(1);
            setAssignedTo(e.target.value);
          }}
        >
          <option value="">All assignees</option>
          <option value="me">Assigned to me</option>
          <option value="unassigned">Unassigned</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading incidents..." />
      ) : incidents.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No incidents match these filters"
          description="Try clearing filters, or run a failure demo health check to create an incident automatically."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Incident</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Assigned To</th>
                  <th className="px-5 py-3 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {incidents.map((inc) => (
                  <tr key={inc._id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/incidents/${inc._id}`}
                          className="font-mono text-xs font-semibold text-brand-600 hover:underline"
                        >
                          {inc.incidentId}
                        </Link>
                        {inc.escalated && (
                          <span className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 ring-1 ring-inset ring-red-600/20">
                            <AlertOctagon className="h-3 w-3" /> Escalated
                          </span>
                        )}
                      </div>
                      <Link
                        to={`/incidents/${inc._id}`}
                        className="mt-0.5 block font-medium text-slate-900 hover:text-brand-600"
                      >
                        {inc.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      {inc.service?.name || '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <SeverityBadge severity={inc.severity} />
                    </td>
                    <td className="px-4 py-3.5">
                      <IncidentStatusBadge status={inc.status} />
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {inc.assignedTo ? (
                        <span className="font-medium text-slate-800">{inc.assignedTo.name}</span>
                      ) : (
                        <span className="text-slate-400">
                          Unassigned
                          {inc.recommendedEngineer && (
                            <span className="block text-[10px] text-brand-600">
                              Rec: {inc.recommendedEngineer.name}
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs text-slate-500">
                      {formatRelativeTime(inc.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={pagination.page}
            pages={pagination.pages}
            total={pagination.total}
            onPageChange={setPage}
          />
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Incident"
        subtitle="Manually declare an incident for a monitored service."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <ErrorBanner message={formError} onDismiss={() => setFormError('')} />

          <div>
            <label className="label-text">Title *</label>
            <input
              type="text"
              className="input-field"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Payments API returning 500 errors"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Affected Service *</label>
              <select
                className="input-field"
                value={form.service}
                onChange={(e) => setForm({ ...form, service: e.target.value })}
                required
              >
                <option value="">Select service...</option>
                {services.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.environment})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Severity</label>
              <select
                className="input-field"
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: e.target.value })}
              >
                <option value="P1">P1 — Critical</option>
                <option value="P2">P2 — High</option>
                <option value="P3">P3 — Medium</option>
                <option value="P4">P4 — Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label-text">Description *</label>
            <textarea
              className="input-field"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the observed impact and symptoms..."
              required
            />
          </div>

          <div>
            <label className="label-text">Assign Engineer (optional)</label>
            <select
              className="input-field"
              value={form.assignedTo}
              onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
            >
              <option value="">Leave unassigned (use recommendation after creation)</option>
              {engineers.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create Incident'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
