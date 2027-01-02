import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Save, Sliders } from 'lucide-react';
import { NotificationSettings } from '../../types';
import { saveEscalationSettings } from '../../services/escalationApi';
import { BOOTSTRAPPED_ADMIN_EMAIL, saveSettingsToFirestore } from '../../services/firebase';

interface Props {
  settings: NotificationSettings;
  isAdmin: boolean;
  adminEmail: string | null;
  onSignInAdmin: () => Promise<void>;
  onRefresh: () => Promise<void>;
}

function formatUpdated12(iso?: string): string {
  if (!iso) return 'Default';
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export const EscalationSettingsPanel: React.FC<Props> = ({
  settings,
  isAdmin,
  adminEmail,
  onSignInAdmin,
  onRefresh,
}) => {
  const [form, setForm] = useState<NotificationSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }

    if (
      form.moderateThreshold >= form.highThreshold ||
      form.highThreshold >= form.extremeThreshold
    ) {
      setStatusMsg({
        type: 'error',
        text: 'Thresholds must follow strict ascending order: Moderate < High < Extreme.',
      });
      return;
    }

    setSaving(true);
    setStatusMsg(null);
    try {
      const updated = await saveEscalationSettings(form);
      await saveSettingsToFirestore(updated, adminEmail || BOOTSTRAPPED_ADMIN_EMAIL).catch(
        (err) => console.warn('Firestore settings sync warning:', err)
      );
      await onRefresh();
      setStatusMsg({
        type: 'success',
        text: 'Escalation thresholds, scheduling intervals, and notification preferences saved.',
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Unable to save escalation settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="hg-card p-5 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--hg-border)]">
        <div>
          <h4 className="text-base font-extrabold text-[var(--hg-text)] flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#D95D39]" aria-hidden="true" />
            <span>Admin Escalation Engine Controls</span>
          </h4>
          <p className="text-xs sm:text-sm text-[var(--hg-text-muted)] mt-0.5">
            Configure monitoring cadence, Heat Index thresholds, cooldowns, and delivery channels.
          </p>
        </div>

        {!isAdmin && (
          <button
            type="button"
            onClick={onSignInAdmin}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-xs font-extrabold cursor-pointer self-start sm:self-auto transition"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign in as Admin to Edit</span>
          </button>
        )}
      </div>

      {statusMsg && (
        <div
          role="status"
          className={`rounded-[10px] px-4 py-3 text-xs sm:text-sm font-semibold border flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Numeric Intervals & Thresholds */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
        <label className="space-y-1.5">
          <span className="font-bold text-[var(--hg-text-secondary)] block">
            Monitoring Frequency (minutes)
          </span>
          <input
            type="number"
            min={1}
            max={120}
            disabled={!isAdmin}
            value={form.monitoringInterval}
            onChange={(e) =>
              setForm({ ...form, monitoringInterval: Number(e.target.value) || 15 })
            }
            className="w-full min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-extrabold tabular-nums text-[var(--hg-text)] disabled:opacity-60"
          />
        </label>

        <label className="space-y-1.5">
          <span className="font-bold text-[var(--hg-text-secondary)] block">
            Alert Cooldown Duration (minutes)
          </span>
          <input
            type="number"
            min={0}
            max={1440}
            disabled={!isAdmin}
            value={form.cooldownMinutes}
            onChange={(e) =>
              setForm({ ...form, cooldownMinutes: Number(e.target.value) || 0 })
            }
            className="w-full min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-extrabold tabular-nums text-[var(--hg-text)] disabled:opacity-60"
          />
        </label>

        <label className="space-y-1.5">
          <span className="font-bold text-[var(--hg-text-secondary)] block">
            Reminder Interval (minutes, 0 = off)
          </span>
          <input
            type="number"
            min={0}
            max={1440}
            disabled={!isAdmin}
            value={form.reminderIntervalMinutes}
            onChange={(e) =>
              setForm({ ...form, reminderIntervalMinutes: Number(e.target.value) || 0 })
            }
            className="w-full min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-extrabold tabular-nums text-[var(--hg-text)] disabled:opacity-60"
          />
        </label>

        <label className="space-y-1.5">
          <span className="font-bold text-[#B45309] dark:text-amber-300 block">
            MODERATE Threshold (°C Heat Index)
          </span>
          <input
            type="number"
            step="0.5"
            disabled={!isAdmin}
            value={form.moderateThreshold}
            onChange={(e) =>
              setForm({ ...form, moderateThreshold: Number(e.target.value) || 32 })
            }
            className="w-full min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-extrabold tabular-nums text-[var(--hg-text)] disabled:opacity-60"
          />
        </label>

        <label className="space-y-1.5">
          <span className="font-bold text-[#C2410C] dark:text-orange-400 block">
            HIGH Threshold (°C Heat Index)
          </span>
          <input
            type="number"
            step="0.5"
            disabled={!isAdmin}
            value={form.highThreshold}
            onChange={(e) =>
              setForm({ ...form, highThreshold: Number(e.target.value) || 36 })
            }
            className="w-full min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-extrabold tabular-nums text-[var(--hg-text)] disabled:opacity-60"
          />
        </label>

        <label className="space-y-1.5">
          <span className="font-bold text-[#B91C1C] dark:text-red-400 block">
            EXTREME Threshold (°C Heat Index)
          </span>
          <input
            type="number"
            step="0.5"
            disabled={!isAdmin}
            value={form.extremeThreshold}
            onChange={(e) =>
              setForm({ ...form, extremeThreshold: Number(e.target.value) || 41 })
            }
            className="w-full min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-extrabold tabular-nums text-[var(--hg-text)] disabled:opacity-60"
          />
        </label>

        <label className="space-y-1.5">
          <span className="font-bold text-[var(--hg-text-secondary)] block">
            SMS Delivery Max Retries
          </span>
          <input
            type="number"
            min={0}
            max={5}
            disabled={!isAdmin}
            value={form.maxRetries}
            onChange={(e) =>
              setForm({
                ...form,
                maxRetries: Math.min(5, Math.max(0, Number(e.target.value) || 0)),
              })
            }
            className="w-full min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-extrabold tabular-nums text-[var(--hg-text)] disabled:opacity-60"
          />
        </label>
      </div>

      {/* Feature Toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-4 border-t border-[var(--hg-border)] text-xs">
        {[
          {
            key: 'escalationEnabled' as const,
            label: 'Auto-Escalation Engine Enabled',
            desc: 'Triggers notifications automatically on threshold increases',
          },
          {
            key: 'pushEnabled' as const,
            label: 'Push Notifications (FCM)',
            desc: 'Send browser push notifications on Moderate / High / Extreme',
          },
          {
            key: 'smsEnabled' as const,
            label: 'Backend SMS Delivery',
            desc: 'Send server-side SMS on High & Extreme to opted-in phones',
          },
          {
            key: 'notifyOnModerate' as const,
            label: 'Notify on MODERATE Escalation',
            desc: 'Send optional push notification when entering Moderate risk',
          },
          {
            key: 'notifyOnDeescalation' as const,
            label: 'De-Escalation & Recovery Alerts',
            desc: 'Notify when Heat Index drops across tiers with verified evidence',
          },
        ].map((item) => (
          <label
            key={item.key}
            className="p-3.5 rounded-[12px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-start gap-2.5 cursor-pointer"
          >
            <input
              type="checkbox"
              disabled={!isAdmin}
              checked={Boolean(form[item.key])}
              onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[var(--hg-action-bg)]"
            />
            <div>
              <span className="font-extrabold text-[var(--hg-text)] block">{item.label}</span>
              <span className="text-[11px] text-[var(--hg-text-muted)]">{item.desc}</span>
            </div>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--hg-border)]">
        <span className="text-xs text-[var(--hg-text-muted)]">
          Last updated: {formatUpdated12(settings.updatedAt)}{' '}
          {settings.updatedBy ? `by ${settings.updatedBy}` : ''}
        </span>

        <button
          type="submit"
          disabled={!isAdmin || saving}
          className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded-[10px] bg-[#D95D39] hover:bg-[#B84726] text-white text-sm font-extrabold transition cursor-pointer disabled:opacity-40 shadow-xs"
        >
          <Save className="w-4 h-4" aria-hidden="true" />
          <span>{saving ? 'Saving Controls...' : 'Save Escalation Controls'}</span>
        </button>
      </div>
    </form>
  );
};
