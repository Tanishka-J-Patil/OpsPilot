import React from 'react';

const base = 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap';

export function ServiceStatusBadge({ status }) {
  const styles = {
    healthy: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    degraded: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    down: 'bg-red-50 text-red-700 ring-red-600/20',
    unknown: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  };
  const dots = {
    healthy: 'bg-emerald-500',
    degraded: 'bg-amber-500',
    down: 'bg-red-500',
    unknown: 'bg-slate-400',
  };
  const labels = {
    healthy: 'Healthy',
    degraded: 'Degraded',
    down: 'Down',
    unknown: 'Unknown',
  };
  const key = status || 'unknown';
  return (
    <span className={`${base} ${styles[key] || styles.unknown}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dots[key] || dots.unknown}`} />
      {labels[key] || key}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const styles = {
    P1: 'bg-red-600 text-white ring-red-700/20',
    P2: 'bg-orange-50 text-orange-700 ring-orange-600/25',
    P3: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    P4: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  };
  return (
    <span className={`${base} ${styles[severity] || styles.P3} font-semibold`}>
      {severity}
    </span>
  );
}

export function IncidentStatusBadge({ status }) {
  const styles = {
    OPEN: 'bg-red-50 text-red-700 ring-red-600/20',
    ACKNOWLEDGED: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    INVESTIGATING: 'bg-blue-50 text-blue-700 ring-blue-600/20',
    MITIGATED: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
    RESOLVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    CLOSED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  };
  return (
    <span className={`${base} ${styles[status] || styles.OPEN}`}>
      {status}
    </span>
  );
}

export function AlertStatusBadge({ status }) {
  const styles = {
    active: 'bg-red-50 text-red-700 ring-red-600/20',
    acknowledged: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  };
  const labels = {
    active: 'Active',
    acknowledged: 'Acknowledged',
    resolved: 'Resolved',
  };
  return (
    <span className={`${base} ${styles[status] || styles.active}`}>
      {labels[status] || status}
    </span>
  );
}

export function RoleBadge({ role }) {
  const styles = {
    admin: 'bg-blue-50 text-blue-700 ring-blue-600/20',
    engineer: 'bg-violet-50 text-violet-700 ring-violet-600/20',
    viewer: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  };
  const labels = {
    admin: 'Admin / Lead',
    engineer: 'Engineer',
    viewer: 'Viewer',
  };
  return (
    <span className={`${base} ${styles[role] || styles.viewer}`}>
      {labels[role] || role}
    </span>
  );
}

export function EnvironmentBadge({ environment }) {
  const styles = {
    Production: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    Staging: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    Development: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  };
  return (
    <span className={`${base} ${styles[environment] || styles.Development}`}>
      {environment}
    </span>
  );
}

export function AvailabilityBadge({ availability }) {
  const styles = {
    available: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    busy: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    offline: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  };
  return (
    <span className={`${base} ${styles[availability] || styles.offline} capitalize`}>
      {availability}
    </span>
  );
}
