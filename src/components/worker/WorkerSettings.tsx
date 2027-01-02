import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  Languages,
  Loader2,
  LocateFixed,
  MapPin,
  Settings,
  Smartphone,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Language } from '../../types';
import {
  deleteOwnUserData,
  mapAppZoneToSignUpArea,
  SavedDeviceLocation,
  setSavedDeviceLocation,
  SIGNUP_AREAS,
  SignUpAreaId,
  updateOwnUserPreferences,
  UserProfileDoc,
} from '../../firebase';
import { findNearestArea, getUserLocation } from '../../services/location';
import {
  getBrowserNotificationPermission,
  requestHeatNotificationPermission,
  sendTestHeatNotification,
} from '../../utils/heatNotifications';
import { Card } from '../ui';

interface WorkerSettingsProps {
  profile: UserProfileDoc | null;
  savedLocation: SavedDeviceLocation | null;
  heatNotifyEnabled: boolean;
  onToggleHeatNotify: (enabled: boolean) => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onProfileUpdated: (
    nextZone: SignUpAreaId,
    nextLang: Language,
    nextSavedLocation: SavedDeviceLocation | null
  ) => void;
  onAccountDeleted: () => void;
  onClose: () => void;
}

export const WorkerSettings: React.FC<WorkerSettingsProps> = ({
  profile,
  savedLocation,
  heatNotifyEnabled,
  onToggleHeatNotify,
  lang,
  onChangeLang,
  onProfileUpdated,
  onAccountDeleted,
  onClose,
}) => {
  const [selectedZone, setSelectedZone] = useState<SignUpAreaId>(profile?.zone || 'koyambedu');
  const [selectedLang, setSelectedLang] = useState<Language>(profile?.lang || lang);
  const [draftGps, setDraftGps] = useState<SavedDeviceLocation | null>(savedLocation);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );
  const [notifyFeedback, setNotifyFeedback] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setSelectedZone(profile.zone);
      setSelectedLang(profile.lang);
    }
  }, [profile]);

  useEffect(() => {
    setDraftGps(savedLocation);
  }, [savedLocation]);

  const handleLanguagePick = (nextLang: Language) => {
    setSelectedLang(nextLang);
    onChangeLang(nextLang);
    setSaveStatus(null);
  };

  const handleUseCurrentLocation = async () => {
    setLocatingGps(true);
    setGpsError(null);
    setSaveStatus(null);
    try {
      const coords = await getUserLocation();
      const nearest = findNearestArea(coords.lat, coords.lng);
      const mappedZone = mapAppZoneToSignUpArea(nearest.id);
      setSelectedZone(mappedZone);
      setDraftGps({
        lat: coords.lat,
        lng: coords.lng,
        nearestZone: mappedZone,
        savedAt: new Date().toISOString(),
      });
    } catch {
      setGpsError(
        lang === 'ta'
          ? 'உங்கள் தற்போதைய இருப்பிடத்தைப் பெற முடியவில்லை. அனுமதியைச் சரிபார்க்கவும்.'
          : 'Could not detect your current GPS location. Please check browser location permissions.'
      );
    } finally {
      setLocatingGps(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveStatus(null);
    setSaving(true);
    try {
      await updateOwnUserPreferences({
        zone: selectedZone,
        lang: selectedLang,
      });
      const finalGps = draftGps ? { ...draftGps, nearestZone: selectedZone } : null;
      setSavedDeviceLocation(finalGps);
      onProfileUpdated(selectedZone, selectedLang, finalGps);
      setSaveStatus({
        type: 'success',
        text:
          selectedLang === 'ta'
            ? 'உங்கள் இருப்பிடம் மற்றும் மொழி அமைப்புகள் சேமிக்கப்பட்டன.'
            : 'Your location and language settings have been saved.',
      });
    } catch {
      setSaveStatus({
        type: 'error',
        text:
          selectedLang === 'ta'
            ? 'அமைப்புகளைச் சேமிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
            : 'Could not update your settings right now. Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEnableOrTogglePush = async () => {
    setNotifyFeedback(null);
    if (permission === 'unsupported') {
      setNotifyFeedback(
        lang === 'ta'
          ? 'இந்த உலாவி புஷ் அறிவிப்புகளை ஆதரிக்கவில்லை.'
          : 'This browser does not support push notifications.'
      );
      return;
    }

    if (permission !== 'granted') {
      const res = await requestHeatNotificationPermission();
      setPermission(res);
      if (res === 'granted') {
        onToggleHeatNotify(true);
        setNotifyFeedback(
          lang === 'ta'
            ? 'வெப்ப உயர்வு எச்சரிக்கை அறிவிப்புகள் இயக்கப்பட்டன.'
            : 'Heat-rise push notifications enabled (Moderate, High, and Extreme).'
        );
      } else {
        setNotifyFeedback(
          lang === 'ta'
            ? 'உலாவி அமைப்புகளில் அறிவிப்பு அனுமதியை இயக்கவும்.'
            : 'Notifications are blocked in your browser settings. Please allow notifications to receive alerts.'
        );
      }
      return;
    }

    const next = !heatNotifyEnabled;
    onToggleHeatNotify(next);
    setNotifyFeedback(
      next
        ? lang === 'ta'
          ? 'வெப்ப உயர்வு அறிவிப்புகள் இயக்கப்பட்டன.'
          : 'Heat-rise push notifications enabled.'
        : lang === 'ta'
          ? 'வெப்ப உயர்வு அறிவிப்புகள் இடைநிறுத்தப்பட்டன.'
          : 'Heat-rise push notifications paused.'
    );
  };

  const handleSendTest = async () => {
    setNotifyFeedback(null);
    let currentPerm = permission;
    if (currentPerm !== 'granted') {
      currentPerm = await requestHeatNotificationPermission();
      setPermission(currentPerm);
    }
    if (currentPerm !== 'granted') {
      setNotifyFeedback(
        lang === 'ta'
          ? 'சோதனை அறிவிப்பை அனுப்ப உலாவி அனுமதி தேவை.'
          : 'Allow browser notifications first to receive the test alert.'
      );
      return;
    }

    const areaObj = SIGNUP_AREAS.find((a) => a.id === selectedZone);
    const locationName = draftGps
      ? lang === 'ta'
        ? 'உங்கள் இருப்பிடம்'
        : 'Your saved location'
      : areaObj
        ? lang === 'ta'
          ? areaObj.labelTa
          : areaObj.labelEn
        : 'Chennai';

    const ok = await sendTestHeatNotification({ locationName, lang: selectedLang });
    setNotifyFeedback(
      ok
        ? lang === 'ta'
          ? 'சோதனை அறிவிப்பு அனுப்பப்பட்டது!'
          : 'Test notification sent!'
        : lang === 'ta'
          ? 'அறிவிப்பைக் காட்ட முடியவில்லை.'
          : 'Could not display notification in this browser window.'
    );
  };

  const handleConfirmDelete = async () => {
    setDeleteError(null);
    setDeleting(true);
    try {
      await deleteOwnUserData();
      setConfirmOpen(false);
      onAccountDeleted();
    } catch {
      setDeleteError(
        lang === 'ta'
          ? 'உங்கள் தரவை நீக்க முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.'
          : 'Could not delete your data right now. Please check your connection and try again.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const permBadge =
    permission === 'granted' && heatNotifyEnabled
      ? {
          text: lang === 'ta' ? 'இயக்கப்பட்டது' : 'Active',
          cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700',
        }
      : permission === 'denied'
        ? {
            text: lang === 'ta' ? 'தடுக்கப்பட்டது' : 'Blocked in browser',
            cls: 'bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-200 border-red-300 dark:border-red-700',
          }
        : {
            text: lang === 'ta' ? 'இடைநிறுத்தப்பட்டது' : 'Paused / Off',
            cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 border-amber-300 dark:border-amber-700',
          };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-5 pb-[calc(7.5rem+env(safe-area-inset-bottom))] lg:pb-12 space-y-6">
      {/* Header + Back Button */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ta' ? 'முகப்புக்குத் திரும்பு' : 'Back to app'}
            className="min-h-[48px] min-w-[48px] rounded-xl bg-[var(--hg-surface)] border border-[var(--hg-border)] flex items-center justify-center text-[var(--hg-text)] hover:bg-[var(--hg-surface-muted)] transition cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--hg-text)] flex items-center gap-2">
              <Settings className="w-5 h-5 text-[var(--hg-text-secondary)]" strokeWidth={1.75} />
              <span>{lang === 'ta' ? 'அமைப்புகள்' : 'Settings'}</span>
            </h2>
            <p className="text-sm text-[var(--hg-text-muted)]">
              {lang === 'ta'
                ? 'உங்கள் இருப்பிடம், மொழி மற்றும் அறிவிப்புகளை நிர்வகிக்கவும்'
                : 'Manage your saved location, language, and heat-rise alerts'}
            </p>
          </div>
        </div>
      </div>

      {/* Saved Profile Name */}
      <Card className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-[12px] bg-[#0B3B3C] text-[#F28F5E] flex items-center justify-center shrink-0">
          <UserIcon className="w-6 h-6" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block">
            {lang === 'ta' ? 'பதிவு செய்யப்பட்ட பெயர்' : 'Signed up as'}
          </span>
          <p className="text-lg font-extrabold text-[var(--hg-text)] truncate">
            {profile?.name || (lang === 'ta' ? 'பயனர்' : 'Heat Guard User')}
          </p>
        </div>
      </Card>

      {/* Saved Location & Language Form */}
      <Card>
        <form onSubmit={handleSavePreferences} className="space-y-5">
          {/* Area + Current GPS Location */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="settings-area"
                className="text-sm font-bold text-[var(--hg-text)] flex items-center gap-2"
              >
                <MapPin className="w-4 h-4 text-[var(--hg-text-muted)]" strokeWidth={1.75} />
                <span>{lang === 'ta' ? 'சேமிக்கப்பட்ட இருப்பிடம்' : 'Saved Location & Area'}</span>
              </label>

              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={locatingGps}
                className="min-h-[44px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] border border-[var(--hg-border)] text-xs font-extrabold text-[var(--hg-link)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <LocateFixed
                  className={`w-4 h-4 shrink-0 ${locatingGps ? 'animate-spin' : ''}`}
                  strokeWidth={2}
                />
                <span>
                  {locatingGps
                    ? lang === 'ta'
                      ? 'கண்டறிகிறது...'
                      : 'Locating...'
                    : lang === 'ta'
                      ? 'தற்போதைய இருப்பிடம் சேமி'
                      : 'Use my current location'}
                </span>
              </button>
            </div>

            {draftGps && (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate tabular-nums">
                    {lang === 'ta'
                      ? `சேமிக்கப்பட்ட GPS: ${draftGps.lat.toFixed(4)}, ${draftGps.lng.toFixed(4)}`
                      : `Saved GPS: ${draftGps.lat.toFixed(4)}, ${draftGps.lng.toFixed(4)}`}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftGps(null);
                    setSaveStatus(null);
                  }}
                  aria-label="Clear saved GPS coordinates"
                  className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {gpsError && (
              <p role="alert" className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                {gpsError}
              </p>
            )}

            <select
              id="settings-area"
              value={selectedZone}
              onChange={(e) => {
                setSelectedZone(e.target.value as SignUpAreaId);
                setDraftGps(null);
                setSaveStatus(null);
              }}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-base font-semibold text-[var(--hg-text)] cursor-pointer"
            >
              {SIGNUP_AREAS.map((area) => (
                <option
                  key={area.id}
                  value={area.id}
                  className="bg-[var(--hg-surface)] text-[var(--hg-text)]"
                >
                  {lang === 'ta' ? `${area.labelTa} (${area.labelEn})` : area.labelEn}
                </option>
              ))}
            </select>
          </div>

          {/* Language */}
          <div className="space-y-2">
            <span className="text-sm font-bold text-[var(--hg-text)] flex items-center gap-2">
              <Languages className="w-4 h-4 text-[var(--hg-text-muted)]" strokeWidth={1.75} />
              <span>{lang === 'ta' ? 'மொழி (Language)' : 'Language'}</span>
            </span>
            <div
              role="group"
              aria-label="App language"
              className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)]"
            >
              <button
                type="button"
                onClick={() => handleLanguagePick('en')}
                aria-pressed={selectedLang === 'en'}
                className={`min-h-[48px] rounded-lg text-sm font-extrabold transition cursor-pointer ${
                  selectedLang === 'en'
                    ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] shadow-xs'
                    : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => handleLanguagePick('ta')}
                aria-pressed={selectedLang === 'ta'}
                className={`min-h-[48px] rounded-[8px] text-sm font-extrabold transition cursor-pointer ${
                  selectedLang === 'ta'
                    ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] shadow-xs'
                    : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
                }`}
              >
                தமிழ் (Tamil)
              </button>
            </div>
          </div>

          {saveStatus && (
            <div
              role="status"
              className={`rounded-xl p-3.5 text-sm font-semibold border flex items-start gap-2.5 ${
                saveStatus.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200'
              }`}
            >
              {saveStatus.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertTriangle className="w-5 h-5 shrink-0 text-red-600 dark:text-red-400" />
              )}
              <span>{saveStatus.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[52px] px-5 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-base font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>{lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Saving changes...'}</span>
              </>
            ) : (
              <span>{lang === 'ta' ? 'மாற்றங்களைச் சேமி' : 'Save changes'}</span>
            )}
          </button>
        </form>
      </Card>

      {/* Heat-Rise Push Notifications Card (Moderate / High / Extreme only) */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-[var(--hg-text)] flex items-center gap-2">
              <Bell className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.75} />
              <span>
                {lang === 'ta' ? 'வெப்ப உயர்வு புஷ் அறிவிப்புகள்' : 'Heat-Rise Push Notifications'}
              </span>
            </h3>
            <p className="text-sm text-[var(--hg-text-secondary)]">
              {lang === 'ta'
                ? 'உங்கள் சேமிக்கப்பட்ட இடத்தில் வெப்பம் மிதமான, அதிக அல்லது தீவிர நிலைக்கு உயரும் போது மட்டும் அறிவிப்பு வரும்.'
                : 'Notifies you automatically whenever your saved location rises into Moderate, High, or Extreme heat.'}
            </p>
          </div>
          <span
            className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${permBadge.cls}`}
          >
            {permBadge.text}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleEnableOrTogglePush}
            className={`min-h-[48px] px-4 rounded-xl text-sm font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${
              permission === 'granted' && heatNotifyEnabled
                ? 'bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-[var(--hg-text)] hover:bg-[var(--hg-border)]'
                : 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] hover:bg-[var(--hg-action-hover)]'
            }`}
          >
            {permission === 'granted' && heatNotifyEnabled ? (
              <>
                <BellOff className="w-4 h-4" />
                <span>{lang === 'ta' ? 'அறிவிப்புகளை நிறுத்து' : 'Pause notifications'}</span>
              </>
            ) : (
              <>
                <Bell className="w-4 h-4" />
                <span>{lang === 'ta' ? 'அறிவிப்புகளை இயக்கு' : 'Enable push alerts'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSendTest}
            className="min-h-[48px] px-4 rounded-xl bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] border border-[var(--hg-border)] text-sm font-bold text-[var(--hg-text)] transition cursor-pointer"
          >
            {lang === 'ta' ? 'சோதனை அறிவிப்பு அனுப்பு' : 'Send test notification'}
          </button>
        </div>

        {notifyFeedback && (
          <p role="status" className="text-xs font-semibold text-[var(--hg-text-secondary)]">
            {notifyFeedback}
          </p>
        )}
      </Card>

      {/* Native Android App (APK) Download Card */}
      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-[12px] bg-[#0B3B3C] text-[#F28F5E] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" strokeWidth={1.85} aria-hidden="true" />
          </div>
          <div className="space-y-1 min-w-0">
            <h3 className="text-base font-extrabold text-[var(--hg-text)]">
              {lang === 'ta' ? 'Android செயலி பதிவிறக்கம் (APK)' : 'Download Native Android App (APK)'}
            </h3>
            <p className="text-sm text-[var(--hg-text-secondary)]">
              {lang === 'ta'
                ? 'v1.2.4 · 16.7 MB · Android 8.0+ — சூரியப் பாதை, வெப்ப வரைபடம், குளிர் வழி, நிழல் & நீர், ESP32 சென்சார் இணைப்பு.'
                : 'v1.2.4 · 16.7 MB · Android 8.0+ — Includes Sun Scale, interactive Street/Satellite Heat Map, CoolRoute, 16 Relief Spots, and ESP32 Portal.'}
            </p>
          </div>
        </div>

        <a
          href="/ChennaiHeatGuard.apk"
          download="ChennaiHeatGuard-v1.2.4.apk"
          className="w-full sm:w-auto min-h-[48px] px-5 rounded-[10px] bg-[#D95D39] hover:bg-[#B84726] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition shadow-xs"
        >
          <Download className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{lang === 'ta' ? 'Android APK பதிவிறக்கு (v1.2.4)' : 'Download ChennaiHeatGuard-v1.2.4.apk'}</span>
        </a>
      </Card>

      {/* Danger Zone: Delete My Data */}
      <Card className="border-red-200 dark:border-red-900/60 space-y-4">
        <div className="space-y-1">
          <h3 className="text-base font-extrabold text-red-700 dark:text-red-400">
            {lang === 'ta' ? 'தரவு மற்றும் தனியுரிமை' : 'Data & Privacy'}
          </h3>
          <p className="text-sm text-[var(--hg-text-secondary)]">
            {lang === 'ta'
              ? 'உங்கள் சுயவிவரம் மற்றும் சேமிக்கப்பட்ட இருப்பிடத்தை நிரந்தரமாக நீக்கலாம்.'
              : 'Permanently delete your stored sign-up details and saved location on this device.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setDeleteError(null);
            setConfirmOpen(true);
          }}
          className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <Trash2 className="w-4 h-4 shrink-0" strokeWidth={2} />
          <span>{lang === 'ta' ? 'என் தரவை நீக்கு' : 'Delete my data'}</span>
        </button>
      </Card>

      {/* Delete Confirmation Dialog */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#10162B]/75 p-4 backdrop-blur-xs">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            aria-describedby="delete-dialog-desc"
            className="w-full max-w-md rounded-[20px] bg-[var(--hg-surface)] border border-[var(--hg-border-strong)] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <div className="space-y-1">
                <h3 id="delete-dialog-title" className="text-lg font-extrabold text-[var(--hg-text)]">
                  {lang === 'ta' ? 'உங்கள் தரவை நீக்கவா?' : 'Delete your data?'}
                </h3>
                <p
                  id="delete-dialog-desc"
                  className="text-sm text-[var(--hg-text-secondary)] leading-relaxed"
                >
                  {lang === 'ta'
                    ? 'இது உங்கள் பெயர், தொலைபேசி, மின்னஞ்சல், சேமிக்கப்பட்ட இருப்பிடம் ஆகியவற்றை நிரந்தரமாக நீக்கி மீண்டும் பதிவு திரைக்கு அழைத்துச் செல்லும்.'
                    : 'This permanently deletes your stored profile, clears your saved location on this device, signs you out, and returns to the sign-up screen.'}
                </p>
              </div>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="rounded-xl p-3 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-700 text-xs font-semibold text-red-900 dark:text-red-200"
              >
                {deleteError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmOpen(false)}
                className="min-h-[48px] px-4 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-bold text-[var(--hg-text)] cursor-pointer transition disabled:opacity-50"
              >
                {lang === 'ta' ? 'ரத்து செய்' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="min-h-[48px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{lang === 'ta' ? 'நீக்கப்படுகிறது...' : 'Deleting...'}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>{lang === 'ta' ? 'ஆம், என் தரவை நீக்கு' : 'Yes, delete my data'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
