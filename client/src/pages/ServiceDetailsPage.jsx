import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Play } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import StatCard from '../components/StatCard';
import {
  AlertStatusBadge,
  EnvironmentBadge,
  IncidentStatusBadge,
  ServiceStatusBadge,
  SeverityBadge,
} from '../components/Badge';
import { formatDateTime, formatTimeOnly } from '../utils/formatters';

export default function ServiceDetailsPage() {
  const { id } = useParams();
  const { isViewer } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await api.get(`/services/${id}`);
      setData(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load service details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleManualCheck = async () => {
    setChecking(true);
    setError('');
    setFeedback('');
    try {
      const res = await api.post(`/services/${id}/check`);
      const out = res.data.data;
      let msg = `Check completed: ${out.status.toUpperCase()} · HTTP ${
        out.metric.statusCode ?? 'N/A'
      } · ${out.metric.responseTime ?? 'N/A'}ms`;
      if (out.incidentCreated && out.incident) {
        msg += ` — Auto-created incident ${out.incident.incidentId}.`;
      }
      setFeedback(msg);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err, 'Health check failed.'));
    } finally {
      setChecking(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading service details..." />;
  if (!data?.service) {
    return (
      <div className="space-y-4">
        <Link to="/services" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Services
        </Link>
        <ErrorBanner message={error || 'Service not found.'} />
      </div>
    );
  }

  const { service, metrics = [], recentAlerts = [], recentIncidents = [], runbooks = [], stats } = data;
  const chartData = metrics.map((m) => ({
    time: formatTimeOnly(m.checkedAt),
    responseTime: m.responseTime ?? 0,
    status: m.status,
  }));

  return (
    <div className="space-y-6">
      <Link
        to="/services"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Service Registry
      </Link>

      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-semibold text-slate-900">{service.name}</h2>
              <ServiceStatusBadge status={service.status} />
              <EnvironmentBadge environment={service.environment} />
              {service.isDemo && (
                <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20">
                  Local Demo Endpoint
                </span>
              )}
            </div>
            <p className="font-mono text-xs text-slate-500">{service.url}</p>
            {service.description && (
              <p className="max-w-3xl text-sm text-slate-600">{service.description}</p>
            )}
            <div className="flex flex-wrap gap-x-6 gap-y-1 pt-1 text-xs text-slate-500">
              <span>Owner: <strong className="text-slate-700">{service.owner?.name || 'Unassigned'}</strong></span>
              <span>Category: <strong className="text-slate-700">{service.category}</strong></span>
              <span>Interval: <strong className="text-slate-700">{service.monitoringInterval}s</strong></span>
              <span>Latency threshold: <strong className="text-slate-700">{service.latencyThreshold}ms</strong></span>
            </div>
          </div>

          {!isViewer && (
            <button
              type="button"
              onClick={handleManualCheck}
              disabled={checking}
              className="btn-primary"
            >
              <Play className="h-4 w-4" />
              {checking ? 'Running Check...' : 'Run Health Check'}
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Uptime"
          value={stats.uptimePercentage !== null ? `${stats.uptimePercentage}%` : '—'}
          subtitle={`${stats.totalChecks} total checks`}
          tone="emerald"
        />
        <StatCard
          title="Avg Response Time"
          value={stats.avgResponseTimeMs !== null ? `${stats.avgResponseTimeMs} ms` : '—'}
          subtitle={`Expected ${service.expectedResponseTime} ms`}
          tone="blue"
        />
        <StatCard
          title="Last Status Code"
          value={service.lastStatusCode ?? '—'}
          subtitle={service.lastError || 'OK'}
          tone={service.status === 'down' ? 'red' : 'slate'}
        />
        <StatCard
          title="Last Checked"
          value={service.lastCheckedAt ? formatTimeOnly(service.lastCheckedAt) : 'Never'}
          subtitle={service.lastCheckedAt ? formatDateTime(service.lastCheckedAt) : 'Run a health check'}
          tone="indigo"
        />
      </div>

      {/* Response-time chart */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-900">Response-Time History (ms)</h3>
        <p className="mb-4 text-xs text-slate-500">
          Dashed amber line represents the configured latency threshold ({service.latencyThreshold}ms).
        </p>
        {chartData.length === 0 ? (
          <EmptyState
            title="No monitoring history yet"
            description="Run a manual health check or wait for the scheduled monitor to collect data."
          />
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <ReferenceLine
                  y={service.latencyThreshold}
                  stroke="#d97706"
                  strokeDasharray="4 4"
                  label={{ value: 'Threshold', position: 'insideTopRight', fontSize: 10, fill: '#b45309' }}
                />
                <Line
                  type="monotone"
                  dataKey="responseTime"
                  stroke="#2563eb"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Recent Incidents & Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">Service Incidents</h3>
          </div>
          {recentIncidents.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-slate-500">No incidents for this service.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentIncidents.map((inc) => (
                <Link
                  key={inc._id}
                  to={`/incidents/${inc._id}`}
                  className="block px-5 py-3 transition hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">{inc.incidentId}</span>
                    <SeverityBadge severity={inc.severity} />
                    <IncidentStatusBadge status={inc.status} />
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-900">{inc.title}</p>
                  <p className="text-[11px] text-slate-500">{formatDateTime(inc.createdAt)}</p>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">Recent Alerts</h3>
          </div>
          {recentAlerts.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-slate-500">No alerts for this service.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentAlerts.map((alert) => (
                <div key={alert._id} className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <SeverityBadge severity={alert.severity} />
                    <AlertStatusBadge status={alert.status} />
                    <span className="text-[11px] text-slate-500">×{alert.occurrenceCount}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-900">{alert.title}</p>
                  <p className="text-xs text-slate-500">{alert.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Monitoring History Table */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Recent Monitoring Checks</h3>
        </div>
        {metrics.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-slate-500">No checks recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">HTTP Code</th>
                  <th className="px-4 py-2.5">Latency</th>
                  <th className="px-4 py-2.5">Trigger</th>
                  <th className="px-5 py-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...metrics].reverse().map((m) => (
                  <tr key={m._id}>
                    <td className="px-5 py-2.5 text-slate-600">{formatDateTime(m.checkedAt)}</td>
                    <td className="px-4 py-2.5">
                      <ServiceStatusBadge status={m.status} />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{m.statusCode ?? '—'}</td>
                    <td className="px-4 py-2.5 tabular-nums text-slate-700">
                      {m.responseTime !== null && m.responseTime !== undefined ? `${m.responseTime} ms` : '—'}
                    </td>
                    <td className="px-4 py-2.5 capitalize text-slate-500">
                      {m.trigger.replace(/_/g, ' ')}
                    </td>
                    <td className="px-5 py-2.5 text-slate-500">{m.errorMessage || 'OK'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Linked Runbooks */}
      {runbooks.length > 0 && (
        <div className="card p-5">
          <div className="mb-3 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-brand-600" />
            <h3 className="text-sm font-semibold text-slate-900">Related Runbooks</h3>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {runbooks.map((rb) => (
              <Link
                key={rb._id}
                to="/runbooks"
                className="rounded-lg border border-slate-200 p-3.5 transition hover:border-brand-300 hover:bg-blue-50/30"
              >
                <p className="text-sm font-medium text-slate-900">{rb.title}</p>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500">{rb.description}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
