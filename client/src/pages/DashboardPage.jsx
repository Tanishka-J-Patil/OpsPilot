import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  Server,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api, { extractErrorMessage } from '../services/api';
import StatCard from '../components/StatCard';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import {
  AlertStatusBadge,
  IncidentStatusBadge,
  SeverityBadge,
} from '../components/Badge';
import { formatDuration, formatRelativeTime } from '../utils/formatters';

const SEVERITY_COLORS = {
  P1: '#dc2626',
  P2: '#ea580c',
  P3: '#d97706',
  P4: '#0284c7',
};

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadOverview = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError('');
    try {
      const res = await api.get('/analytics/overview');
      setData(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load dashboard overview.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  if (loading) return <LoadingSpinner label="Loading dashboard metrics..." />;

  const services = data?.services || { total: 0, healthy: 0, degraded: 0, down: 0, unknown: 0 };
  const alerts = data?.alerts || { active: 0 };
  const incidents = data?.incidents || { open: 0, critical: 0 };
  const reliability = data?.reliability || {
    mttaMinutes: 0,
    mttrMinutes: 0,
    uptimePercentage: 0,
    hasMetrics: false,
  };
  const severityData = data?.charts?.severityDistribution || [];
  const healthData = (data?.charts?.serviceHealthDistribution || []).filter((d) => d.count > 0);
  const recentIncidents = data?.recentIncidents || [];
  const recentAlerts = data?.recentAlerts || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Operations Overview</h2>
          <p className="text-xs text-slate-500">
            Live telemetry aggregated directly from MongoDB monitoring records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadOverview(true)}
          disabled={refreshing}
          className="btn-secondary"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {/* Service Health KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Services"
          value={services.total}
          subtitle={`${services.unknown} awaiting first check`}
          icon={Server}
          tone="blue"
        />
        <StatCard
          title="Healthy"
          value={services.healthy}
          subtitle="Within latency threshold"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Degraded"
          value={services.degraded}
          subtitle="Slow response detected"
          icon={AlertTriangle}
          tone="amber"
        />
        <StatCard
          title="Down"
          value={services.down}
          subtitle="Failed or timed out"
          icon={AlertOctagon}
          tone="red"
        />
      </div>

      {/* Incident & Reliability KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard title="Active Alerts" value={alerts.active} icon={AlertTriangle} tone="amber" />
        <StatCard title="Open Incidents" value={incidents.open} icon={Activity} tone="blue" />
        <StatCard title="Critical (P1)" value={incidents.critical} icon={ShieldAlert} tone="red" />
        <StatCard
          title="MTTA"
          value={formatDuration(reliability.mttaMinutes)}
          subtitle="Mean time to ack"
          icon={Clock}
          tone="indigo"
        />
        <StatCard
          title="MTTR"
          value={formatDuration(reliability.mttrMinutes)}
          subtitle="Mean time to resolve"
          icon={Clock}
          tone="slate"
        />
        <StatCard
          title="Service Uptime"
          value={reliability.hasMetrics ? `${reliability.uptimePercentage}%` : '—'}
          subtitle={reliability.hasMetrics ? 'Last 30 days' : 'No checks yet'}
          icon={TrendingUp}
          tone="emerald"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Service Health Distribution</h3>
            <p className="text-xs text-slate-500">Current health state across registered services</p>
          </div>
          {healthData.length === 0 ? (
            <EmptyState
              icon={Server}
              title="No services registered"
              description="Add a service in the Service Registry to begin tracking health status."
              action={
                <Link to="/services" className="btn-primary text-xs">
                  Go to Services
                </Link>
              }
            />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={healthData}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={92}
                    paddingAngle={3}
                  >
                    {healthData.map((entry) => (
                      <Cell key={entry.status} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="-mt-3 flex flex-wrap items-center justify-center gap-4 text-xs">
                {healthData.map((entry) => (
                  <span key={entry.status} className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                    {entry.status}: <strong className="text-slate-900">{entry.count}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="card p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Incident Severity Distribution</h3>
            <p className="text-xs text-slate-500">All recorded incidents grouped by priority</p>
          </div>
          {severityData.every((d) => d.count === 0) ? (
            <EmptyState
              icon={CheckCircle2}
              title="No incidents recorded"
              description="Incidents will appear automatically when monitoring detects qualifying failures."
            />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={severityData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="severity" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {severityData.map((entry) => (
                      <Cell key={entry.severity} fill={SEVERITY_COLORS[entry.severity] || '#2563eb'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent Incidents</h3>
            <Link
              to="/incidents"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentIncidents.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Activity}
                title="No recent incidents"
                description="All clear — no incidents have been created yet."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentIncidents.map((inc) => (
                <Link
                  key={inc._id}
                  to={`/incidents/${inc._id}`}
                  className="flex items-start justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {inc.incidentId}
                      </span>
                      <SeverityBadge severity={inc.severity} />
                      <IncidentStatusBadge status={inc.status} />
                    </div>
                    <p className="mt-1 truncate text-sm font-medium text-slate-900">{inc.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {inc.service?.name || 'Unknown service'} ·{' '}
                      {inc.assignedTo ? `Assigned to ${inc.assignedTo.name}` : 'Unassigned'}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {formatRelativeTime(inc.createdAt)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent Alerts</h3>
            <Link
              to="/alerts"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentAlerts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={AlertTriangle}
                title="No recent alerts"
                description="Trigger a health check on a service to see live alerts here."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentAlerts.map((alert) => (
                <div
                  key={alert._id}
                  className="flex items-start justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={alert.severity} />
                      <AlertStatusBadge status={alert.status} />
                      {alert.occurrenceCount > 1 && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          ×{alert.occurrenceCount}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm font-medium text-slate-900">{alert.title}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {alert.service?.name || 'Service'} · {alert.alertType.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {formatRelativeTime(alert.lastSeenAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
