import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Edit2,
  Eye,
  Play,
  Plus,
  Search,
  Server,
  Trash2,
} from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import useDebounce from '../hooks/useDebounce';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { EnvironmentBadge, ServiceStatusBadge } from '../components/Badge';
import { formatRelativeTime, parseCommaList } from '../utils/formatters';

const INITIAL_FORM = {
  name: '',
  description: '',
  url: '',
  environment: 'Development',
  owner: '',
  category: 'API',
  tags: '',
  expectedResponseTime: 300,
  monitoringInterval: 60,
  latencyThreshold: 800,
  monitoringEnabled: true,
};

export default function ServicesPage() {
  const { isAdmin, isViewer } = useAuth();
  const [services, setServices] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [checkingId, setCheckingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchServices = useCallback(async () => {
    setError('');
    try {
      const params = {};
      if (debouncedSearch) params.search = debouncedSearch;
      if (statusFilter) params.status = statusFilter;
      if (envFilter) params.environment = envFilter;
      const { data } = await api.get('/services', { params });
      setServices(data.data || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load services.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, envFilter]);

  useEffect(() => {
    fetchServices();
  }, [fetchServices]);

  useEffect(() => {
    api
      .get('/users', { params: { active: 'true' } })
      .then((res) => setUsers(res.data.data || []))
      .catch(() => {});
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(INITIAL_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (service) => {
    setEditing(service);
    setForm({
      name: service.name || '',
      description: service.description || '',
      url: service.url || '',
      environment: service.environment || 'Development',
      owner: service.owner?._id || '',
      category: service.category || 'API',
      tags: (service.tags || []).join(', '),
      expectedResponseTime: service.expectedResponseTime || 300,
      monitoringInterval: service.monitoringInterval || 60,
      latencyThreshold: service.latencyThreshold || 800,
      monitoringEnabled: service.monitoringEnabled !== false,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        tags: parseCommaList(form.tags),
        expectedResponseTime: Number(form.expectedResponseTime),
        monitoringInterval: Number(form.monitoringInterval),
        latencyThreshold: Number(form.latencyThreshold),
        owner: form.owner || null,
      };
      if (editing) {
        await api.patch(`/services/${editing._id}`, payload);
        setFeedback(`Updated "${payload.name}".`);
      } else {
        await api.post('/services', payload);
        setFeedback(`Registered "${payload.name}".`);
      }
      setModalOpen(false);
      fetchServices();
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to save service.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCheck = async (service) => {
    setCheckingId(service._id);
    setError('');
    setFeedback('');
    try {
      const { data } = await api.post(`/services/${service._id}/check`);
      const res = data.data;
      let msg = `${service.name}: ${res.status.toUpperCase()} (${res.metric.responseTime ?? 'N/A'}ms)`;
      if (res.incidentCreated && res.incident) {
        msg += ` — Created incident ${res.incident.incidentId}.`;
      } else if (res.alertGrouped) {
        msg += ' — Grouped into existing active alert.';
      }
      setFeedback(msg);
      fetchServices();
    } catch (err) {
      setError(extractErrorMessage(err, 'Health check failed.'));
    } finally {
      setCheckingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/services/${deleteTarget._id}`);
      setFeedback(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      fetchServices();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete service.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Service Registry</h2>
          <p className="text-xs text-slate-500">
            Configure HTTP health endpoints, latency thresholds, and ownership.
          </p>
        </div>
        {isAdmin && (
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus className="h-4 w-4" />
            Register Service
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {/* Filters */}
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            className="input-field pl-9"
            placeholder="Search by name, description, or URL..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="input-field w-auto"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="healthy">Healthy</option>
          <option value="degraded">Degraded</option>
          <option value="down">Down</option>
          <option value="unknown">Unknown</option>
        </select>
        <select
          className="input-field w-auto"
          value={envFilter}
          onChange={(e) => setEnvFilter(e.target.value)}
        >
          <option value="">All environments</option>
          <option value="Development">Development</option>
          <option value="Staging">Staging</option>
          <option value="Production">Production</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading services..." />
      ) : services.length === 0 ? (
        <EmptyState
          icon={Server}
          title="No services found"
          description="Register a monitored HTTP service (or local /api/demo/* endpoint) to start health checks."
          action={
            isAdmin && (
              <button type="button" onClick={openCreate} className="btn-primary text-xs">
                <Plus className="h-4 w-4" /> Register Service
              </button>
            )
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Service</th>
                  <th className="px-4 py-3">Environment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Latency</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Last Check</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {services.map((service) => (
                  <tr key={service._id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/services/${service._id}`}
                          className="font-medium text-slate-900 hover:text-brand-600"
                        >
                          {service.name}
                        </Link>
                        {service.isDemo && (
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20">
                            DEMO
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 max-w-xs truncate font-mono text-[11px] text-slate-500">
                        {service.url}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <EnvironmentBadge environment={service.environment} />
                    </td>
                    <td className="px-4 py-3.5">
                      <ServiceStatusBadge status={service.status} />
                    </td>
                    <td className="px-4 py-3.5 text-xs tabular-nums text-slate-700">
                      {service.lastResponseTime !== null && service.lastResponseTime !== undefined
                        ? `${service.lastResponseTime} ms`
                        : '—'}
                      <span className="block text-[10px] text-slate-400">
                        threshold {service.latencyThreshold} ms
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {service.owner?.name || 'Unassigned'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {formatRelativeTime(service.lastCheckedAt)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {!isViewer && (
                          <button
                            type="button"
                            onClick={() => handleCheck(service)}
                            disabled={checkingId === service._id}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            title="Run manual health check"
                          >
                            <Play className="h-3 w-3" />
                            {checkingId === service._id ? 'Checking...' : 'Check'}
                          </button>
                        )}
                        <Link
                          to={`/services/${service._id}`}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="View details"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(service)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              title="Edit service"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(service)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                              title="Delete service"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Service' : 'Register New Service'}
        subtitle="Only public http/https endpoints or explicitly configured local /api/demo/* endpoints are allowed (SSRF protection)."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <ErrorBanner message={formError} onDismiss={() => setFormError('')} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Service Name *</label>
              <input
                type="text"
                className="input-field"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Payments API"
                required
              />
            </div>
            <div>
              <label className="label-text">Environment</label>
              <select
                className="input-field"
                value={form.environment}
                onChange={(e) => setForm({ ...form, environment: e.target.value })}
              >
                <option value="Development">Development</option>
                <option value="Staging">Staging</option>
                <option value="Production">Production</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label-text">Health Check URL *</label>
            <input
              type="url"
              className="input-field font-mono text-xs"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="http://localhost:5000/api/demo/status"
              required
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Local demo endpoints: <code>/api/demo/status</code>, <code>/api/demo/health</code>,{' '}
              <code>/api/demo/slow</code>, <code>/api/demo/failure</code>
            </p>
          </div>

          <div>
            <label className="label-text">Description</label>
            <textarea
              className="input-field"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What does this service do?"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label-text">Category</label>
              <input
                type="text"
                className="input-field"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="API, Auth, Payments..."
              />
            </div>
            <div>
              <label className="label-text">Owner</label>
              <select
                className="input-field"
                value={form.owner}
                onChange={(e) => setForm({ ...form, owner: e.target.value })}
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Tags (comma-separated)</label>
              <input
                type="text"
                className="input-field"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                placeholder="payments, api, node"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label-text">Expected Response (ms)</label>
              <input
                type="number"
                min={10}
                max={60000}
                className="input-field"
                value={form.expectedResponseTime}
                onChange={(e) => setForm({ ...form, expectedResponseTime: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Latency Threshold (ms)</label>
              <input
                type="number"
                min={50}
                max={60000}
                className="input-field"
                value={form.latencyThreshold}
                onChange={(e) => setForm({ ...form, latencyThreshold: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Check Interval (sec)</label>
              <input
                type="number"
                min={15}
                max={3600}
                className="input-field"
                value={form.monitoringInterval}
                onChange={(e) => setForm({ ...form, monitoringInterval: e.target.value })}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              checked={form.monitoringEnabled}
              onChange={(e) => setForm({ ...form, monitoringEnabled: e.target.checked })}
            />
            Enable automatic scheduled monitoring checks
          </label>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn-secondary"
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Service'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete service"
        message={`Are you sure you want to delete "${deleteTarget?.name}" and its monitoring history? This action cannot be undone.`}
        confirmLabel="Delete"
        loading={deleting}
        danger
      />
    </div>
  );
}
