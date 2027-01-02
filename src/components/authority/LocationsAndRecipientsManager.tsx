import React, { useEffect, useState } from 'react';
import {
  Eye,
  Lock,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { MonitoredLocation, RecipientSubscription, RiskLevel } from '../../types';
import {
  deleteAdminRecipient,
  deleteMonitoredLocation,
  EscalationOverviewResponse,
  fetchAdminRecipients,
  fetchTargetingPreview,
  saveAdminRecipient,
  saveMonitoredLocation,
  TargetingPreviewResponse,
} from '../../services/escalationApi';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  deleteRecipientFromFirestore,
  saveMonitoredLocationToFirestore,
  saveRecipientToFirestore,
} from '../../services/firebase';
import { Card } from '../ui';

interface Props {
  overview: EscalationOverviewResponse;
  isAdmin: boolean;
  onSignInAdmin: () => Promise<void>;
  onRefresh: () => Promise<void>;
}

export const LocationsAndRecipientsManager: React.FC<Props> = ({
  overview,
  isAdmin,
  onSignInAdmin,
  onRefresh,
}) => {
  const { locations, recipientsMasked } = overview;

  const [fullRecipients, setFullRecipients] = useState<RecipientSubscription[] | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add Location form
  const [newLocName, setNewLocName] = useState('');
  const [newLocRegion, setNewLocRegion] = useState('');
  const [newLocLat, setNewLocLat] = useState('');
  const [newLocLng, setNewLocLng] = useState('');

  // Add Recipient form
  const [recName, setRecName] = useState('');
  const [recPhone, setRecPhone] = useState('');
  const [recLocationIds, setRecLocationIds] = useState<string[]>(['t-nagar']);
  const [recPush, setRecPush] = useState(true);
  const [recSms, setRecSms] = useState(true);
  const [recConsent, setRecConsent] = useState(true);
  const [recMinRisk, setRecMinRisk] = useState<'moderate' | 'high' | 'extreme'>('high');

  // Targeting Preview
  const [previewLocationId, setPreviewLocationId] = useState<string>('t-nagar');
  const [previewRisk, setPreviewRisk] = useState<RiskLevel>('extreme');
  const [previewResult, setPreviewResult] = useState<TargetingPreviewResponse | null>(null);

  useEffect(() => {
    let active = true;
    if (isAdmin) {
      fetchAdminRecipients()
        .then((list) => {
          if (active) setFullRecipients(list);
        })
        .catch(() => {
          if (active) setFullRecipients(null);
        });
    } else {
      setFullRecipients(null);
    }
    return () => {
      active = false;
    };
  }, [isAdmin, overview]);

  useEffect(() => {
    fetchTargetingPreview(previewLocationId, previewRisk)
      .then(setPreviewResult)
      .catch(() => {});
  }, [previewLocationId, previewRisk, overview]);

  const displayedRecipients = fullRecipients || recipientsMasked;

  const toggleLocationEnabled = async (loc: MonitoredLocation) => {
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    setBusyId(loc.locationId);
    setFeedback(null);
    try {
      const updated = await saveMonitoredLocation({ ...loc, enabled: !loc.enabled });
      await saveMonitoredLocationToFirestore(updated).catch(() => {});
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not update location.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    const lat = parseFloat(newLocLat);
    const lng = parseFloat(newLocLng);
    if (!newLocName.trim() || Number.isNaN(lat) || Number.isNaN(lng)) {
      setFeedback({ type: 'error', text: 'Provide valid location name, latitude, and longitude.' });
      return;
    }

    setBusyId('add-loc');
    setFeedback(null);
    try {
      const locId = newLocName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const saved = await saveMonitoredLocation({
        locationId: locId || `loc-${Date.now()}`,
        name: newLocName.trim(),
        region: newLocRegion.trim() || newLocName.trim(),
        lat,
        lng,
        enabled: true,
      });
      await saveMonitoredLocationToFirestore(saved).catch(() => {});
      setNewLocName('');
      setNewLocRegion('');
      setNewLocLat('');
      setNewLocLng('');
      await onRefresh();
      setFeedback({ type: 'success', text: `Added monitored region: ${saved.name}` });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to add location.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteLocation = async (locationId: string) => {
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    setBusyId(locationId);
    try {
      await deleteMonitoredLocation(locationId);
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to delete location.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRecipientLoc = (locId: string) => {
    setRecLocationIds((prev) =>
      prev.includes(locId) ? prev.filter((id) => id !== locId) : [...prev, locId]
    );
  };

  const handleAddRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    if (!recName.trim() || recLocationIds.length === 0) {
      setFeedback({ type: 'error', text: 'Recipient name and at least one location are required.' });
      return;
    }

    setBusyId('add-rec');
    setFeedback(null);
    try {
      const saved = await saveAdminRecipient({
        name: recName.trim(),
        phone: recPhone.trim(),
        locationIds: recLocationIds,
        pushEnabled: recPush,
        smsEnabled: recSms,
        consentGranted: recConsent,
        active: true,
        minRiskLevel: recMinRisk,
      });
      await saveRecipientToFirestore(saved).catch(() => {});
      setRecName('');
      setRecPhone('');
      await onRefresh();
      setFeedback({ type: 'success', text: `Saved alert subscriber: ${saved.name}` });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to save recipient.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRecipientActive = async (rec: RecipientSubscription) => {
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    setBusyId(rec.id);
    try {
      const saved = await saveAdminRecipient({ ...rec, active: !rec.active });
      await saveRecipientToFirestore(saved).catch(() => {});
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed updating recipient status.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRecipientConsent = async (rec: RecipientSubscription) => {
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    setBusyId(rec.id);
    try {
      const saved = await saveAdminRecipient({ ...rec, consentGranted: !rec.consentGranted });
      await saveRecipientToFirestore(saved).catch(() => {});
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed updating consent.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRecipient = async (recId: string) => {
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    setBusyId(recId);
    try {
      await deleteAdminRecipient(recId);
      await deleteRecipientFromFirestore(recId).catch(() => {});
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to delete recipient.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {!isAdmin && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/70 rounded-[14px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-950 dark:text-amber-100">
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309] dark:text-amber-300" aria-hidden="true" />
            <span>
              Viewing masked recipient summaries. Sign in as administrator (
              <strong>{BOOTSTRAPPED_ADMIN_EMAIL}</strong>) to add locations, manage phone numbers, toggle opt-in status, or remove subscribers.
            </span>
          </div>
          <button
            type="button"
            onClick={onSignInAdmin}
            className="min-h-[44px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-xs font-extrabold shrink-0 cursor-pointer transition"
          >
            Admin Google Sign-In
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`rounded-[12px] px-4 py-3 text-xs sm:text-sm font-semibold border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Location-Based Notification Targeting Preview */}
      <Card as="section" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-extrabold text-[var(--hg-text)] flex items-center gap-2">
              <Eye className="w-4 h-4 text-[var(--hg-link)]" aria-hidden="true" />
              <span>Location-Based Notification Targeting Check</span>
            </h4>
            <p className="text-xs text-[var(--hg-text-muted)] mt-0.5">
              Verifies only opted-in, active subscribers subscribed to the affected location are notified.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Preview location"
              value={previewLocationId}
              onChange={(e) => setPreviewLocationId(e.target.value)}
              className="min-h-[44px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)]"
            >
              {locations.map((l) => (
                <option key={l.locationId} value={l.locationId}>
                  {l.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Preview risk level"
              value={previewRisk}
              onChange={(e) => setPreviewRisk(e.target.value as RiskLevel)}
              className="min-h-[44px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-bold uppercase text-[var(--hg-text)]"
            >
              <option value="low">LOW</option>
              <option value="moderate">MODERATE</option>
              <option value="high">HIGH</option>
              <option value="extreme">EXTREME</option>
            </select>
          </div>
        </div>

        {previewResult && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-[12px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)]">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block mb-1.5">
                SMS Targets Matched ({previewResult.smsCount})
              </span>
              {previewResult.smsRecipients.length === 0 ? (
                <span className="text-[var(--hg-text-muted)]">
                  No opted-in SMS recipients for this location &amp; risk level.
                </span>
              ) : (
                <ul className="space-y-1">
                  {previewResult.smsRecipients.map((r) => (
                    <li key={r.id} className="font-bold text-[var(--hg-text)]">
                      &bull; {r.name}{' '}
                      <span className="font-normal text-[var(--hg-text-muted)]">
                        ({r.locationIds.join(', ')})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-3.5 rounded-[12px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)]">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block mb-1.5">
                Push Targets Matched ({previewResult.pushCount} subscribers &middot;{' '}
                {previewResult.deviceTokenCount} devices)
              </span>
              {previewResult.pushRecipients.length === 0 ? (
                <span className="text-[var(--hg-text-muted)]">
                  No opted-in push recipients for this location &amp; risk level.
                </span>
              ) : (
                <ul className="space-y-1">
                  {previewResult.pushRecipients.map((r) => (
                    <li key={r.id} className="font-bold text-[var(--hg-text)]">
                      &bull; {r.name}{' '}
                      <span className="font-normal text-[var(--hg-text-muted)]">
                        ({r.locationIds.join(', ')})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Card>

      {/* 2. Monitored Locations Panel */}
      <Card as="section" className="space-y-4">
        <div>
          <h4 className="text-base font-extrabold text-[var(--hg-text)] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#D95D39]" aria-hidden="true" />
            <span>Monitored Locations ({locations.length})</span>
          </h4>
          <p className="text-xs text-[var(--hg-text-muted)] mt-0.5">
            Only locations marked <strong>Enabled</strong> are evaluated by the autonomous backend scheduler.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {locations.map((loc) => (
            <div
              key={loc.locationId}
              className="p-3.5 rounded-[12px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="font-extrabold text-sm text-[var(--hg-text)] truncate">
                  {loc.name}
                </div>
                <div className="text-xs text-[var(--hg-text-muted)] tabular-nums">
                  {loc.lat.toFixed(3)}, {loc.lng.toFixed(3)} &middot; {loc.region || 'TN'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={busyId === loc.locationId}
                  onClick={() => toggleLocationEnabled(loc)}
                  className={`min-h-[38px] px-3 rounded-[8px] text-xs font-bold border cursor-pointer transition ${
                    loc.enabled
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800'
                      : 'bg-[var(--hg-surface)] text-[var(--hg-text-muted)] border-[var(--hg-border)]'
                  }`}
                >
                  {loc.enabled ? 'Enabled' : 'Disabled'}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDeleteLocation(loc.locationId)}
                    title="Remove location"
                    aria-label={`Remove ${loc.name}`}
                    className="min-h-[38px] min-w-[38px] rounded-[8px] text-[var(--hg-text-muted)] hover:text-[#B91C1C] flex items-center justify-center transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddLocation}
          className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 pt-3 border-t border-[var(--hg-border)]"
        >
          <input
            type="text"
            placeholder="Location name (e.g. Ambattur)"
            value={newLocName}
            onChange={(e) => setNewLocName(e.target.value)}
            className="sm:col-span-2 min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm text-[var(--hg-text)]"
          />
          <input
            type="text"
            placeholder="Region (e.g. Chennai)"
            value={newLocRegion}
            onChange={(e) => setNewLocRegion(e.target.value)}
            className="min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm text-[var(--hg-text)]"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.0001"
              placeholder="Lat"
              value={newLocLat}
              onChange={(e) => setNewLocLat(e.target.value)}
              className="min-h-[46px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm tabular-nums text-[var(--hg-text)]"
            />
            <input
              type="number"
              step="0.0001"
              placeholder="Lng"
              value={newLocLng}
              onChange={(e) => setNewLocLng(e.target.value)}
              className="min-h-[46px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm tabular-nums text-[var(--hg-text)]"
            />
          </div>
          <button
            type="submit"
            disabled={busyId === 'add-loc'}
            className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-xs font-extrabold cursor-pointer transition"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Location</span>
          </button>
        </form>
      </Card>

      {/* 3. Subscribed Recipients & Consent Management */}
      <Card as="section" className="space-y-5">
        <div>
          <h4 className="text-base font-extrabold text-[var(--hg-text)] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
            <span>Recipients &amp; Consent Management ({displayedRecipients.length})</span>
          </h4>
          <p className="text-xs text-[var(--hg-text-muted)] mt-0.5">
            Supports multiple phone numbers per location, multi-location subscriptions, channel preferences, and opt-in consent enforcement.
          </p>
        </div>

        {/* Add Recipient Form */}
        <form
          onSubmit={handleAddRecipient}
          className="p-4 rounded-[12px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] space-y-3.5"
        >
          <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-secondary)] flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-[#D95D39]" aria-hidden="true" />
            <span>Enroll Alert Recipient</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Recipient Name or Crew Role"
              value={recName}
              onChange={(e) => setRecName(e.target.value)}
              className="min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface)] border border-[var(--hg-border)] text-sm text-[var(--hg-text)]"
            />
            <input
              type="tel"
              placeholder="Phone (+9198400xxxxx)"
              value={recPhone}
              onChange={(e) => setRecPhone(e.target.value)}
              className="min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface)] border border-[var(--hg-border)] text-sm font-mono text-[var(--hg-text)]"
            />
            <select
              value={recMinRisk}
              onChange={(e) => setRecMinRisk(e.target.value as 'moderate' | 'high' | 'extreme')}
              className="min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface)] border border-[var(--hg-border)] text-sm font-bold text-[var(--hg-text)]"
            >
              <option value="moderate">Notify at MODERATE+</option>
              <option value="high">Notify at HIGH+</option>
              <option value="extreme">Notify at EXTREME Only</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-[var(--hg-text-muted)] block">
              Subscribed Locations:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {locations.map((loc) => {
                const selected = recLocationIds.includes(loc.locationId);
                return (
                  <button
                    key={loc.locationId}
                    type="button"
                    onClick={() => handleToggleRecipientLoc(loc.locationId)}
                    className={`min-h-[38px] px-3 rounded-[8px] text-xs font-bold border cursor-pointer transition ${
                      selected
                        ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] border-[var(--hg-action-bg)]'
                        : 'bg-[var(--hg-surface)] text-[var(--hg-text-secondary)] border-[var(--hg-border)]'
                    }`}
                  >
                    {loc.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--hg-border)]">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--hg-text-secondary)]">
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={recPush}
                  onChange={(e) => setRecPush(e.target.checked)}
                  className="h-4 w-4 accent-[var(--hg-action-bg)]"
                />
                <span>Push Alerts</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={recSms}
                  onChange={(e) => setRecSms(e.target.checked)}
                  className="h-4 w-4 accent-[var(--hg-action-bg)]"
                />
                <span>SMS Alerts</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px] font-bold text-[#15803D] dark:text-emerald-400">
                <input
                  type="checkbox"
                  checked={recConsent}
                  onChange={(e) => setRecConsent(e.target.checked)}
                  className="h-4 w-4 accent-[#15803D]"
                />
                <span>Explicit Opt-in Consent Granted</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={busyId === 'add-rec'}
              className="min-h-[46px] px-5 rounded-[10px] bg-[#15803D] hover:bg-[#166534] text-white text-xs font-extrabold cursor-pointer transition"
            >
              Save Subscriber
            </button>
          </div>
        </form>

        {/* Recipients Table */}
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--hg-surface-muted)] border-b border-[var(--hg-border)] text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)]">
                <th className="py-3 px-3">Recipient</th>
                <th className="py-3 px-3">Phone</th>
                <th className="py-3 px-3">Locations</th>
                <th className="py-3 px-3">Channels &amp; Min Risk</th>
                <th className="py-3 px-3">Consent</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hg-border)]">
              {displayedRecipients.map((rec) => (
                <tr key={rec.id} className="hover:bg-[var(--hg-surface-muted)]/60 transition-colors">
                  <td className="py-3 px-3 font-extrabold text-[var(--hg-text)]">{rec.name}</td>
                  <td className="py-3 px-3 font-mono text-[var(--hg-text-secondary)] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3 text-[var(--hg-text-muted)]" aria-hidden="true" />
                      {rec.phone || 'Push-only'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-[var(--hg-text-secondary)]">
                    {rec.locationIds.join(', ')}
                  </td>
                  <td className="py-3 px-3 text-[var(--hg-text)]">
                    <span className="font-bold">
                      {[rec.pushEnabled ? 'Push' : null, rec.smsEnabled ? 'SMS' : null]
                        .filter(Boolean)
                        .join(' + ') || 'None'}
                    </span>
                    <span className="text-[var(--hg-text-muted)]">
                      {' '}
                      &middot; {rec.minRiskLevel.toUpperCase()}+
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      disabled={busyId === rec.id}
                      onClick={() => handleToggleRecipientConsent(rec)}
                      className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                        rec.consentGranted
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800'
                          : 'bg-red-50 text-red-900 border-red-200 dark:bg-red-950/50 dark:text-red-200 dark:border-red-800'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                      {rec.consentGranted ? 'Opted In' : 'Opted Out'}
                    </button>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      disabled={busyId === rec.id}
                      onClick={() => handleToggleRecipientActive(rec)}
                      className={`min-h-[34px] px-2.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                        rec.active
                          ? 'bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800'
                          : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-muted)] border-[var(--hg-border)]'
                      }`}
                    >
                      {rec.active ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="py-3 px-3 text-right">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRecipient(rec.id)}
                        className="min-h-[38px] min-w-[38px] rounded-[8px] text-[var(--hg-text-muted)] hover:text-[#B91C1C] inline-flex items-center justify-center cursor-pointer"
                        title="Delete subscriber"
                        aria-label={`Delete ${rec.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
