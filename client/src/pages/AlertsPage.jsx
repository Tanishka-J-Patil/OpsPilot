import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, Eye, Link2, Search } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import useDebounce from '../hooks/useDebounce';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import { AlertStatusBadge, SeverityBadge } from '../components/Badge';
import { formatDateTime } from '../utils/formatters';

export default function AlertsPage() {
  const { isViewer } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [services, setServices] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 300);

  const [selectedAlert, setSelectedAlert] = useState(null);
  const [linkTarget, setLinkTarget] = useState(null);
  const [linkIncidentId, setLinkIncidentId] = useState('');

  const fetchAlerts = useCallback(async () => {
    setError('');
    try {
      const params = { page, limit: 20 };
      if (debouncedSearch) params.search = debouncedSearch;
      if (severity) params.severity = severity;
      if (status) params.status = status;
      if (serviceId) params.service = serviceId;
      const { data } = await api.get('/alerts', { params });
      setAlerts(data.data || []);
      setPagination(data.pagination || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load alerts.'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, severity, status, serviceId]);

  useEffect(() => {
    fetchAlerts();
  }, [fetchAlerts]);

  useEffect(() => {
    api.get('/services').then((res) => setServices(res.data.data || [])).catch(() => {});
    api
      .get('/incidents', { params: { status: 'active', limit: 50 } })
      .then((res) => setIncidents(res.data.data || []))
      .catch(() => {});
  }, []);

  const handleAcknowledge = async (alert) => {
    setError('');
    setFeedback('');
    try {
      await api.patch(`/alerts/${alert._id}/acknowledge`);
      setFeedback(`Alert "${alert.title}" acknowledged.`);
      fetchAlerts();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to acknowledge alert.'));
    }
  };

  const handleLinkIncident = async (e) => {
    e.preventDefault();
    if (!linkTarget || !linkIncidentId) return;
    try {
      await api.patch(`/alerts/${linkTarget._id}/link-incident`, { incidentId: linkIncidentId });
      setFeedback('Alert linked to incident.');
      setLinkTarget(null);
      setLinkIncidentId('');
      fetchAlerts();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to link alert.'));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Alerts</h2>
        <p className="text-xs text-slate-500">
          Repeated failures on the same service are grouped automatically by fingerprint.
        </p>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="card flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            className="input-field pl-9"
            placeholder="Search alerts..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </div>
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
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="resolved">Resolved</option>
        </select>
        <select
          className="input-field w-auto"
          value={serviceId}
          onChange={(e) => {
            setPage(1);
            setServiceId(e.target.value);
          }}
        >
          <option value="">All services</option>
          {services.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading alerts..." />
      ) : alerts.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No alerts found"
          description="Alerts are generated automatically when monitored services fail or exceed latency thresholds."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Alert</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Count</th>
                  <th className="px-4 py-3">Incident</th>
                  <th className="px-4 py-3">Last Seen</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {alerts.map((alert) => (
                  <tr key={alert._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{alert.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {alert.alertType.replace(/_/g, ' ')}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      {alert.service?.name || '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <SeverityBadge severity={alert.severity} />
                    </td>
                    <td className="px-4 py-3.5">
                      <AlertStatusBadge status={alert.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                        ×{alert.occurrenceCount}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {alert.incident ? (
                        <Link
                          to={`/incidents/${alert.incident._id}`}
                          className="font-mono font-semibold text-brand-600 hover:underline"
                        >
                          {alert.incident.incidentId}
                        </Link>
                      ) : (
                        <span className="text-slate-400">Unlinked</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {formatDateTime(alert.lastSeenAt)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {!isViewer && alert.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => handleAcknowledge(alert)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            title="Acknowledge alert"
                          >
                            <Check className="h-3 w-3" /> Ack
                          </button>
                        )}
                        {!isViewer && !alert.incident && (
                          <button
                            type="button"
                            onClick={() => {
                              setLinkTarget(alert);
                              setLinkIncidentId('');
                            }}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title="Link to incident"
                          >
                            <Link2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedAlert(alert)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="View details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </div>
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

      {/* Alert Details Modal */}
      <Modal
        open={Boolean(selectedAlert)}
        onClose={() => setSelectedAlert(null)}
        title={selectedAlert?.title || 'Alert Details'}
        size="md"
      >
        {selectedAlert && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <SeverityBadge severity={selectedAlert.severity} />
              <AlertStatusBadge status={selectedAlert.status} />
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                {selectedAlert.occurrenceCount} occurrence{selectedAlert.occurrenceCount > 1 ? 's' : ''}
              </span>
            </div>
            <p className="text-slate-700">{selectedAlert.description}</p>
            <dl className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-xs">
              <div>
                <dt className="text-slate-500">Service</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{selectedAlert.service?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Alert Type</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{selectedAlert.alertType}</dd>
              </div>
              <div>
                <dt className="text-slate-500">First Seen</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{formatDateTime(selectedAlert.firstSeenAt)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Last Seen</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{formatDateTime(selectedAlert.lastSeenAt)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Deduplication Fingerprint</dt>
                <dd className="mt-0.5 font-mono text-[11px] text-slate-700">{selectedAlert.fingerprint}</dd>
              </div>
              {selectedAlert.acknowledgedBy && (
                <div className="col-span-2">
                  <dt className="text-slate-500">Acknowledged By</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {selectedAlert.acknowledgedBy.name} ({formatDateTime(selectedAlert.acknowledgedAt)})
                  </dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </Modal>

      {/* Link to Incident Modal */}
      <Modal
        open={Boolean(linkTarget)}
        onClose={() => setLinkTarget(null)}
        title="Link Alert to Incident"
        size="sm"
      >
        <form onSubmit={handleLinkIncident} className="space-y-4">
          <p className="text-xs text-slate-600">
            Associate <strong>{linkTarget?.title}</strong> with an existing active incident.
          </p>
          <div>
            <label className="label-text">Select Active Incident</label>
            <select
              className="input-field"
              value={linkIncidentId}
              onChange={(e) => setLinkIncidentId(e.target.value)}
              required
            >
              <option value="">Choose an incident...</option>
              {incidents.map((inc) => (
                <option key={inc._id} value={inc._id}>
                  {inc.incidentId} — {inc.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLinkTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Link Incident
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
