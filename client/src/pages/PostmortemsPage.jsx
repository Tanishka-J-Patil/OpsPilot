import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import { SeverityBadge } from '../components/Badge';
import { formatDateTime } from '../utils/formatters';

export default function PostmortemsPage() {
  const [postmortems, setPostmortems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/postmortems')
      .then((res) => setPostmortems(res.data.data || []))
      .catch((err) => setError(extractErrorMessage(err, 'Failed to load postmortems.')))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Postmortem Reports</h2>
        <p className="text-xs text-slate-500">
          Blameless incident reviews created after recovery verification and resolution.
        </p>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {loading ? (
        <LoadingSpinner label="Loading postmortems..." />
      ) : postmortems.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No postmortems published yet"
          description="Resolve an incident and click 'Create Postmortem' on its detail page to record root cause and lessons learned."
          action={
            <Link to="/incidents" className="btn-primary text-xs">
              View Incidents
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {postmortems.map((pm) => (
            <article key={pm._id} className="card p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {pm.incident && (
                      <Link
                        to={`/incidents/${pm.incident._id}`}
                        className="font-mono text-xs font-semibold text-brand-600 hover:underline"
                      >
                        {pm.incident.incidentId}
                      </Link>
                    )}
                    {pm.incident?.severity && <SeverityBadge severity={pm.incident.severity} />}
                    {pm.incident?.service?.name && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {pm.incident.service.name}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold text-slate-900">
                    {pm.incident?.title || pm.summary}
                  </h3>
                </div>
                <div className="text-right text-[11px] text-slate-500">
                  <p>By {pm.authoredBy?.name || 'Engineer'}</p>
                  <p>{formatDateTime(pm.createdAt)}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
                <div>
                  <h4 className="font-semibold uppercase tracking-wide text-slate-500">Summary</h4>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700">{pm.summary}</p>
                </div>
                <div>
                  <h4 className="font-semibold uppercase tracking-wide text-slate-500">Root Cause</h4>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700">{pm.rootCause}</p>
                </div>
                <div>
                  <h4 className="font-semibold uppercase tracking-wide text-slate-500">Impact</h4>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700">{pm.impact}</p>
                </div>
                <div>
                  <h4 className="font-semibold uppercase tracking-wide text-slate-500">Resolution</h4>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700">{pm.resolution}</p>
                </div>
              </div>

              {pm.preventiveActions?.length > 0 && (
                <div className="mt-4 text-xs">
                  <h4 className="font-semibold uppercase tracking-wide text-slate-500">
                    Preventive Actions
                  </h4>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                    {pm.preventiveActions.map((act, idx) => (
                      <li key={idx}>{act}</li>
                    ))}
                  </ul>
                </div>
              )}

              {pm.lessonsLearned && (
                <div className="mt-4 rounded-lg bg-slate-50 p-3.5 text-xs">
                  <h4 className="font-semibold text-slate-700">Lessons Learned</h4>
                  <p className="mt-1 text-slate-600">{pm.lessonsLearned}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
