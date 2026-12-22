import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
import { AvailabilityBadge, ServiceStatusBadge } from '../components/Badge';
import { formatDuration } from '../utils/formatters';

const SEVERITY_COLORS = { P1: '#dc2626', P2: '#ea580c', P3: '#d97706', P4: '#0284c7' };

export default function AnalyticsPage() {
  const [overview, setOverview] = useState(null);
  const [serviceStats, setServiceStats] = useState([]);
  const [engineerStats, setEngineerStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadAll = async () => {
      try {
        const [ovRes, svcRes, engRes] = await Promise.all([
          api.get('/analytics/overview'),
          api.get('/analytics/services'),
          api.get('/analytics/engineers'),
        ]);
        setOverview(ovRes.data.data);
        setServiceStats(svcRes.data.data || []);
        setEngineerStats(engRes.data.data || []);
      } catch (err) {
        setError(extractErrorMessage(err, 'Failed to load analytics.'));
      } finally {
        setLoading(false);
      }
    };
    loadAll();
  }, []);

  if (loading) return <LoadingSpinner label="Computing analytics from MongoDB..." />;

  const reliability = overview?.reliability || {};
  const trendData = overview?.charts?.incidentsOverTime || [];
  const severityData = overview?.charts?.severityDistribution || [];
  const healthData = (overview?.charts?.serviceHealthDistribution || []).filter((d) => d.count > 0);
  const mostAffected = [...serviceStats]
    .filter((s) => s.incidentCount > 0)
    .sort((a, b) => b.incidentCount - a.incidentCount)
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Analytics & Reliability Reports</h2>
        <p className="text-xs text-slate-500">
          All metrics are computed dynamically from stored MongoDB services, metrics, and incidents.
        </p>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Avg Response Time"
          value={reliability.hasMetrics ? `${reliability.avgResponseTimeMs} ms` : '—'}
          subtitle="Across monitored probes"
          icon={Activity}
          tone="blue"
        />
        <StatCard
          title="MTTA"
          value={formatDuration(reliability.mttaMinutes)}
          subtitle="Mean Time to Acknowledge"
          icon={Clock}
          tone="indigo"
        />
        <StatCard
          title="MTTR"
          value={formatDuration(reliability.mttrMinutes)}
          subtitle="Mean Time to Resolve"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Overall Uptime"
          value={reliability.hasMetrics ? `${reliability.uptimePercentage}%` : '—'}
          subtitle="Last 30 days"
          icon={TrendingUp}
          tone="emerald"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900">Incidents Over Time (14 Days)</h3>
          <p className="mb-4 text-xs text-slate-500">Daily count of created incidents</p>
          {trendData.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No incident history yet"
              description="Trend data will appear once incidents are recorded."
            />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#2563eb"
                    fill="#dbeafe"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900">Incidents by Severity</h3>
          <p className="mb-4 text-xs text-slate-500">Priority distribution across all incidents</p>
          {severityData.every((d) => d.count === 0) ? (
            <EmptyState title="No incidents recorded" description="Severity breakdown is empty." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={severityData}>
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

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900">Service Health Distribution</h3>
          <p className="mb-4 text-xs text-slate-500">Current operational status counts</p>
          {healthData.length === 0 ? (
            <EmptyState title="No services registered" />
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
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {healthData.map((entry) => (
                      <Cell key={entry.status} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900">Most Frequently Affected Services</h3>
          <p className="mb-4 text-xs text-slate-500">Ranked by total incidents recorded</p>
          {mostAffected.length === 0 ? (
            <EmptyState title="No affected services yet" description="No incidents have impacted any service." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mostAffected} layout="vertical" margin={{ left: 20, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={130}
                    tick={{ fontSize: 11, fill: '#334155' }}
                  />
                  <Tooltip />
                  <Bar dataKey="incidentCount" fill="#2563eb" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Engineer Workload Table */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-900">Engineer Workload</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Engineer</th>
                <th className="px-4 py-3">Availability</th>
                <th className="px-4 py-3">Active Assigned</th>
                <th className="px-4 py-3">Total Assigned</th>
                <th className="px-4 py-3">Resolved</th>
                <th className="px-5 py-3">Avg Resolve Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {engineerStats.map((eng) => (
                <tr key={eng._id}>
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{eng.name}</p>
                    <p className="text-[11px] text-slate-500">{eng.jobTitle || eng.role}</p>
                  </td>
                  <td className="px-4 py-3">
                    <AvailabilityBadge availability={eng.availability} />
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums text-slate-900">
                    {eng.activeAssigned}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-700">{eng.totalAssigned}</td>
                  <td className="px-4 py-3 tabular-nums text-emerald-700">{eng.resolvedCount}</td>
                  <td className="px-5 py-3 tabular-nums text-slate-600">
                    {eng.avgResolveMinutes !== null ? formatDuration(eng.avgResolveMinutes) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Service Uptime Table */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-900">Service Reliability Breakdown</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Service</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Uptime</th>
                <th className="px-4 py-3">Avg Latency</th>
                <th className="px-4 py-3">Checks</th>
                <th className="px-5 py-3">Incidents</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {serviceStats.map((s) => (
                <tr key={s._id}>
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{s.name}</p>
                    <p className="text-[11px] text-slate-500">{s.environment} · {s.category}</p>
                  </td>
                  <td className="px-4 py-3">
                    <ServiceStatusBadge status={s.status} />
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums text-slate-900">
                    {s.uptimePercentage !== null ? `${s.uptimePercentage}%` : '—'}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-700">
                    {s.avgResponseTimeMs !== null ? `${s.avgResponseTimeMs} ms` : '—'}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-600">{s.totalChecks}</td>
                  <td className="px-5 py-3 tabular-nums text-slate-700">{s.incidentCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
