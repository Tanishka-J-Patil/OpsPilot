import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, UserMinus, Users } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { AvailabilityBadge, RoleBadge } from '../components/Badge';
import { parseCommaList } from '../utils/formatters';

const INITIAL_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'engineer',
  jobTitle: '',
  department: 'Platform Engineering',
  skills: '',
  availability: 'available',
};

export default function TeamPage() {
  const { isAdmin, user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [deactivateTarget, setDeactivateTarget] = useState(null);

  const loadUsers = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/users');
      setUsers(data.data || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load team members.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreate = () => {
    setEditing(null);
    setForm(INITIAL_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditing(u);
    setForm({
      name: u.name || '',
      email: u.email || '',
      password: '',
      role: u.role || 'engineer',
      jobTitle: u.jobTitle || '',
      department: u.department || 'Platform Engineering',
      skills: (u.skills || []).join(', '),
      availability: u.availability || 'available',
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
        name: form.name,
        role: form.role,
        jobTitle: form.jobTitle,
        department: form.department,
        skills: parseCommaList(form.skills),
        availability: form.availability,
      };
      if (editing) {
        if (form.password) payload.password = form.password;
        await api.patch(`/users/${editing._id}`, payload);
        setFeedback(`Updated ${form.name}.`);
      } else {
        payload.email = form.email;
        payload.password = form.password;
        await api.post('/users', payload);
        setFeedback(`Added ${form.name} to the team.`);
      }
      setModalOpen(false);
      loadUsers();
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to save team member.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    try {
      await api.delete(`/users/${deactivateTarget._id}`);
      setFeedback(`Deactivated ${deactivateTarget.name}.`);
      setDeactivateTarget(null);
      loadUsers();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to deactivate member.'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Team Management</h2>
          <p className="text-xs text-slate-500">
            Manage roles, technical skills, and availability used by the engineer recommendation engine.
          </p>
        </div>
        {isAdmin && (
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus className="h-4 w-4" />
            Add Member
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {loading ? (
        <LoadingSpinner label="Loading team members..." />
      ) : users.length === 0 ? (
        <EmptyState icon={Users} title="No team members found" />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Availability</th>
                  <th className="px-4 py-3">Skills</th>
                  <th className="px-4 py-3">Active Incidents</th>
                  <th className="px-4 py-3">Status</th>
                  {isAdmin && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u._id} className={!u.active ? 'opacity-50' : ''}>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{u.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {u.email} · {u.jobTitle || u.department}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-4 py-3.5">
                      <AvailabilityBadge availability={u.availability} />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {(u.skills || []).length === 0 ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : (
                          u.skills.map((skill) => (
                            <span
                              key={skill}
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
                            >
                              {skill}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold tabular-nums text-slate-700">
                      {u.activeIncidents || 0}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {u.active ? (
                        <span className="text-emerald-700">Active</span>
                      ) : (
                        <span className="text-slate-400">Inactive</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title="Edit member"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          {u.active && String(u._id) !== String(currentUser?._id) && (
                            <button
                              type="button"
                              onClick={() => setDeactivateTarget(u)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                              title="Deactivate member"
                            >
                              <UserMinus className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Team Member' : 'Add Team Member'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <ErrorBanner message={formError} onDismiss={() => setFormError('')} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Full Name *</label>
              <input
                type="text"
                className="input-field"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="label-text">Email *</label>
              <input
                type="email"
                className="input-field"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                disabled={Boolean(editing)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">
                Password {editing ? '(leave blank to keep)' : '*'}
              </label>
              <input
                type="password"
                className="input-field"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                minLength={8}
                required={!editing}
              />
            </div>
            <div>
              <label className="label-text">Role</label>
              <select
                className="input-field"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="admin">Admin / DevOps Lead</option>
                <option value="engineer">Engineer</option>
                <option value="viewer">Viewer / Engineering Manager</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Job Title</label>
              <input
                type="text"
                className="input-field"
                value={form.jobTitle}
                onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                placeholder="e.g. Backend Engineer"
              />
            </div>
            <div>
              <label className="label-text">Availability</label>
              <select
                className="input-field"
                value={form.availability}
                onChange={(e) => setForm({ ...form, availability: e.target.value })}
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
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
              placeholder="payments, auth, api, mongodb"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Member'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleDeactivate}
        title="Deactivate team member"
        message={`Deactivate ${deactivateTarget?.name}? They will no longer be able to sign in or receive new assignments.`}
        confirmLabel="Deactivate"
        danger
      />
    </div>
  );
}
