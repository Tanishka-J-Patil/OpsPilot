import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';
import ErrorBanner from '../components/ErrorBanner';

const DEMO_CREDENTIALS = [
  { label: 'Admin / DevOps Lead', email: 'admin@opspilot.dev', password: 'Admin@12345' },
  { label: 'Engineer (Priya)', email: 'priya@opspilot.dev', password: 'Engineer@12345' },
  { label: 'Viewer (Manager)', email: 'manager@opspilot.dev', password: 'Viewer@12345' },
];

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (cred) => {
    setEmail(cred.email);
    setPassword(cred.password);
    setError('');
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left branding panel */}
      <div className="hidden w-[44%] flex-col justify-between bg-navy-900 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600">
            <ShieldCheck className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">OpsPilot</h1>
            <p className="text-xs text-slate-400">Incident Detection & Reliability Management</p>
          </div>
        </div>

        <div className="max-w-md space-y-5">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            Detect problems. Assign engineers. Restore services.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Centralized HTTP service monitoring, deduplicated alerting, rule-based engineer
            recommendations, structured incident lifecycles, and live recovery verification.
          </p>
          <div className="grid grid-cols-2 gap-4 pt-3 text-xs text-slate-300">
            <div className="rounded-lg border border-slate-700/80 bg-slate-800/50 p-3.5">
              <p className="font-semibold text-white">SSRF-Protected Probes</p>
              <p className="mt-1 text-slate-400">Validated URLs and redirect checks on every poll.</p>
            </div>
            <div className="rounded-lg border border-slate-700/80 bg-slate-800/50 p-3.5">
              <p className="font-semibold text-white">Verified Recovery</p>
              <p className="mt-1 text-slate-400">Fresh health check required before incident resolution.</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          OpsPilot Assessment Project · MERN Stack
        </p>
      </div>

      {/* Right login form */}
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="text-lg font-semibold text-slate-900">OpsPilot</span>
          </div>

          <div className="card p-7">
            <h2 className="text-xl font-semibold text-slate-900">Sign in to OpsPilot</h2>
            <p className="mt-1 text-xs text-slate-500">
              Use your assigned credentials to access the operations workspace.
            </p>

            <div className="mt-5">
              <ErrorBanner message={error} onDismiss={() => setError('')} />
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="email" className="label-text">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    className="input-field pl-9"
                    placeholder="you@opspilot.dev"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="label-text">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    className="input-field pl-9"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </div>

              <button type="submit" className="btn-primary w-full py-2.5" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-5">
              <p className="mb-2.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Local Demo Accounts (Seeded)
              </p>
              <div className="space-y-1.5">
                {DEMO_CREDENTIALS.map((cred) => (
                  <button
                    key={cred.email}
                    type="button"
                    onClick={() => fillDemo(cred)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs transition hover:border-brand-300 hover:bg-blue-50/40"
                  >
                    <span className="font-medium text-slate-800">{cred.label}</span>
                    <span className="text-[11px] text-slate-500">{cred.email}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
