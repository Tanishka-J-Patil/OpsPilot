import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Save, Sliders } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ErrorBanner from '../components/ErrorBanner';
import { parseCommaList } from '../utils/formatters';

export default function SettingsPage() {
  const { user, isAdmin, setUser } = useAuth();

  const [profile, setProfile] = useState({
    name: user?.name || '',
    jobTitle: user?.jobTitle || '',
    department: user?.department || '',
    availability: user?.availability || 'available',
    skills: (user?.skills || []).join(', '),
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [error, setError] = useState('');

  const [demoInfo, setDemoInfo] = useState(null);
  const [updatingDemo, setUpdatingDemo] = useState(false);
  const [demoMsg, setDemoMsg] = useState('');

  useEffect(() => {
    api
      .get('/demo/mode')
      .then((res) => setDemoInfo(res.data))
      .catch(() => setDemoInfo(null));
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg('');
    setError('');
    try {
      const { data } = await api.patch('/auth/profile', {
        name: profile.name,
        jobTitle: profile.jobTitle,
        department: profile.department,
        availability: profile.availability,
        skills: parseCommaList(profile.skills),
      });
      setUser(data.user);
      localStorage.setItem('opspilot_user', JSON.stringify(data.user));
      setProfileMsg('Profile updated successfully.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDemoMode = async (mode) => {
    setUpdatingDemo(true);
    setDemoMsg('');
    setError('');
    try {
      const { data } = await api.patch('/demo/mode', { mode });
      setDemoInfo((prev) => ({ ...prev, mode: data.mode }));
      setDemoMsg(data.message);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to switch demo mode.'));
    } finally {
      setUpdatingDemo(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Settings</h2>
        <p className="text-xs text-slate-500">
          Update your profile preferences and control local development demo endpoints.
        </p>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {/* Profile Settings */}
      <div className="card max-w-2xl p-6">
        <h3 className="text-sm font-semibold text-slate-900">My Profile</h3>
        <p className="mb-4 text-xs text-slate-500">
          Your availability and skills directly affect engineer recommendations for new incidents.
        </p>

        {profileMsg && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
            {profileMsg}
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Full Name</label>
              <input
                type="text"
                className="input-field"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="label-text">Email (read-only)</label>
              <input type="email" className="input-field" value={user?.email || ''} disabled />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Job Title</label>
              <input
                type="text"
                className="input-field"
                value={profile.jobTitle}
                onChange={(e) => setProfile({ ...profile, jobTitle: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Availability</label>
              <select
                className="input-field"
                value={profile.availability}
                onChange={(e) => setProfile({ ...profile, availability: e.target.value })}
              >
                <option value="available">Available</option>
                <option value="busy">Busy</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label-text">Skills (comma-separated)</label>
            <input
              type="text"
              className="input-field"
              value={profile.skills}
              onChange={(e) => setProfile({ ...profile, skills: e.target.value })}
              placeholder="payments, api, auth, mongodb"
            />
          </div>

          <button type="submit" className="btn-primary" disabled={savingProfile}>
            <Save className="h-4 w-4" />
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </div>

      {/* Demo Controls */}
      {demoInfo && (
        <div className="card max-w-2xl p-6">
          <div className="flex items-start gap-2.5">
            <Sliders className="mt-0.5 h-4 w-4 text-brand-600" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Local Demo Service Simulator
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {demoInfo.note} Switch the state of <code>/api/demo/status</code> to demonstrate
                real failure detection, incident creation, and recovery verification.
              </p>
            </div>
          </div>

          {demoMsg && (
            <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-medium text-blue-800">
              {demoMsg}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                mode: 'healthy',
                label: 'Healthy (HTTP 200)',
                desc: 'Returns immediate 200 OK',
                icon: CheckCircle2,
                activeClass: 'border-emerald-500 bg-emerald-50 text-emerald-900',
              },
              {
                mode: 'slow',
                label: `Slow (${demoInfo.slowDelayMs}ms)`,
                desc: 'Triggers HIGH_LATENCY alert',
                icon: Activity,
                activeClass: 'border-amber-500 bg-amber-50 text-amber-900',
              },
              {
                mode: 'failure',
                label: 'Failure (HTTP 500)',
                desc: 'Triggers SERVICE_DOWN incident',
                icon: AlertTriangle,
                activeClass: 'border-red-500 bg-red-50 text-red-900',
              },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = demoInfo.mode === item.mode;
              return (
                <button
                  key={item.mode}
                  type="button"
                  disabled={!isAdmin || updatingDemo}
                  onClick={() => handleDemoMode(item.mode)}
                  className={`rounded-lg border p-3.5 text-left transition ${
                    isActive
                      ? item.activeClass
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </div>
                  <p className="mt-1 text-[11px] opacity-80">{item.desc}</p>
                  {isActive && (
                    <span className="mt-2 inline-block text-[10px] font-bold uppercase">
                      Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {!isAdmin && (
            <p className="mt-3 text-[11px] text-slate-500">
              Only Admin / DevOps Lead users can switch the demo simulator state.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
