import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Edit2, Plus, Trash2 } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatDateTime, parseLines } from '../utils/formatters';

const INITIAL_FORM = {
  title: '',
  description: '',
  service: '',
  category: 'Availability',
  troubleshootingSteps: '',
  recoveryInstructions: '',
};

export default function RunbooksPage() {
  const { isAdmin } = useAuth();
  const [runbooks, setRunbooks] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadRunbooks = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/runbooks');
      setRunbooks(data.data || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load runbooks.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRunbooks();
    api.get('/services').then((res) => setServices(res.data.data || [])).catch(() => {});
  }, [loadRunbooks]);

  const openCreate = () => {
    setEditing(null);
    setForm(INITIAL_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (rb) => {
    setEditing(rb);
    setForm({
      title: rb.title || '',
      description: rb.description || '',
      service: rb.service?._id || '',
      category: rb.category || 'General',
      troubleshootingSteps: (rb.troubleshootingSteps || []).join('\n'),
      recoveryInstructions: (rb.recoveryInstructions || []).join('\n'),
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
        title: form.title,
        description: form.description,
        service: form.service || null,
        category: form.category,
        troubleshootingSteps: parseLines(form.troubleshootingSteps),
        recoveryInstructions: parseLines(form.recoveryInstructions),
      };
      if (editing) {
        await api.patch(`/runbooks/${editing._id}`, payload);
        setFeedback(`Updated "${form.title}".`);
      } else {
        await api.post('/runbooks', payload);
        setFeedback(`Created "${form.title}".`);
      }
      setModalOpen(false);
      loadRunbooks();
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to save runbook.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/runbooks/${deleteTarget._id}`);
      setFeedback(`Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
      loadRunbooks();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete runbook.'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Runbooks</h2>
          <p className="text-xs text-slate-500">
            Actionable troubleshooting playbooks visible to engineers during incident investigation.
          </p>
        </div>
        {isAdmin && (
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus className="h-4 w-4" />
            New Runbook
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
        <LoadingSpinner label="Loading runbooks..." />
      ) : runbooks.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No runbooks yet"
          description="Create operational runbooks to guide engineers through triage and recovery."
          action={
            isAdmin && (
              <button type="button" onClick={openCreate} className="btn-primary text-xs">
                <Plus className="h-4 w-4" /> New Runbook
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {runbooks.map((rb) => (
            <div key={rb._id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20">
                      {rb.category}
                    </span>
                    {rb.service && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {rb.service.name}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-slate-900">{rb.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">{rb.description}</p>
                </div>
                {isAdmin && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(rb)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                      title="Edit runbook"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(rb)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Delete runbook"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {rb.troubleshootingSteps?.length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Troubleshooting Steps
                  </p>
                  <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs text-slate-700">
                    {rb.troubleshootingSteps.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}

              {rb.recoveryInstructions?.length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Recovery Instructions
                  </p>
                  <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs text-slate-700">
                    {rb.recoveryInstructions.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="mt-auto border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                Updated {formatDateTime(rb.updatedAt)} · By {rb.updatedBy?.name || rb.createdBy?.name || 'Admin'}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Runbook' : 'Create Runbook'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <ErrorBanner message={formError} onDismiss={() => setFormError('')} />

          <div>
            <label className="label-text">Title *</label>
            <input
              type="text"
              className="input-field"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Related Service (optional)</label>
              <select
                className="input-field"
                value={form.service}
                onChange={(e) => setForm({ ...form, service: e.target.value })}
              >
                <option value="">All services (General)</option>
                {services.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Category</label>
              <input
                type="text"
                className="input-field"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Availability, Performance, Auth..."
              />
            </div>
          </div>

          <div>
            <label className="label-text">Description *</label>
            <textarea
              className="input-field"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
            />
          </div>

          <div>
            <label className="label-text">Troubleshooting Steps (one per line)</label>
            <textarea
              className="input-field"
              rows={4}
              value={form.troubleshootingSteps}
              onChange={(e) => setForm({ ...form, troubleshootingSteps: e.target.value })}
              placeholder="Check HTTP status code&#10;Inspect recent deployments"
            />
          </div>

          <div>
            <label className="label-text">Recovery Instructions (one per line)</label>
            <textarea
              className="input-field"
              rows={4}
              value={form.recoveryInstructions}
              onChange={(e) => setForm({ ...form, recoveryInstructions: e.target.value })}
              placeholder="Restore failing dependency&#10;Run recovery verification on incident"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Runbook'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete runbook"
        message={`Delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
