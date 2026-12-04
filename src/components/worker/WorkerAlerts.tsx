import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Droplets,
  HeartPulse,
  LogOut,
  MapPin,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Umbrella,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { HeatAlert, Language, MonitoredLocation, ZoneDetail } from '../../types';
import { TRANSLATIONS } from '../../utils/translations';
import { getRiskToken } from '../../theme/tokens';
import { Card, RiskBadge } from '../ui';
import { recordBreakLog } from '../../services/api';
import {
  fetchEscalationOverview,
  submitWorkerSubscription,
} from '../../services/escalationApi';
import {
  fetchUserRecipientsFromFirestore,
  listenForegroundFcmMessages,
  registerFcmDeviceToken,
  saveRecipientToFirestore,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuth,
} from '../../services/firebase';

interface Props {
  alerts: HeatAlert[];
  zones: ZoneDetail[];
  selectedZoneId: string;
  lang: Language;
  onRefreshBreaks?: () => void;
  todayBreakCount: number;
}

export const WorkerAlerts: React.FC<Props> = ({
  alerts,
  zones,
  selectedZoneId,
  lang,
  onRefreshBreaks,
  todayBreakCount,
}) => {
  const t = TRANSLATIONS[lang];
  const currentZone = zones.find((z) => z.id === selectedZoneId) || zones[0];

  const [breakLoggedRecently, setBreakLoggedRecently] = useState(false);
  const [isLoggingBreak, setIsLoggingBreak] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [foregroundBanner, setForegroundBanner] = useState<{
    title: string;
    body: string;
  } | null>(null);

  // Safety Tips Carousel state
  const [tipIndex, setTipIndex] = useState<number>(0);

  // Multi-step subscription form state (pure UI step tracker + inline validation)
  const [formStep, setFormStep] = useState<1 | 2 | 3>(1);
  const [stepError, setStepError] = useState<string | null>(null);

  // Worker Firebase Auth & Multi-Location SMS/Push Subscription State (unchanged)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [monitoredLocations, setMonitoredLocations] = useState<MonitoredLocation[]>([]);
  const [subName, setSubName] = useState('');
  const [subPhone, setSubPhone] = useState('');
  const [subLocations, setSubLocations] = useState<string[]>([selectedZoneId || 'koyambedu']);
  const [subPushEnabled, setSubPushEnabled] = useState(true);
  const [subSmsEnabled, setSubSmsEnabled] = useState(true);
  const [subConsent, setSubConsent] = useState(false);
  const [subActive, setSubActive] = useState(true);
  const [subMinRisk, setSubMinRisk] = useState<'moderate' | 'high' | 'extreme'>('high');
  const [isSavingSub, setIsSavingSub] = useState(false);
  const [subFeedback, setSubFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    fetchEscalationOverview()
      .then((res) => setMonitoredLocations(res.locations))
      .catch(() => {});

    let unsubFcm = () => {};
    listenForegroundFcmMessages((msg) => {
      setForegroundBanner({ title: msg.title, body: msg.body });
    }).then((unsub) => {
      unsubFcm = unsub;
    });

    const unsubAuth = subscribeAuth(async (user) => {
      setFirebaseUser(user);
      if (user) {
        setSubName((prev) => prev || user.displayName || user.email?.split('@')[0] || '');
        try {
          const existing = await fetchUserRecipientsFromFirestore();
          if (existing.length > 0) {
            const first = existing[0];
            setSubName(first.name);
            setSubPhone(first.phone);
            setSubLocations(first.locationIds);
            setSubPushEnabled(first.pushEnabled);
            setSubSmsEnabled(first.smsEnabled);
            setSubConsent(first.consentGranted);
            setSubActive(first.active);
            setSubMinRisk(first.minRiskLevel);
          }
        } catch {
          // Ignore if no existing subscription yet
        }
      }
    });

    return () => {
      unsubAuth();
      unsubFcm();
    };
  }, []);

  // Handle "I took a break" (unchanged logic)
  const handleTakeBreak = async () => {
    setIsLoggingBreak(true);
    try {
      await recordBreakLog({
        zone_id: currentZone.id,
        zone_name: currentZone.name,
        duration_mins: 15,
        note: '15m Shaded Rest & Hydration',
      });
      setBreakLoggedRecently(true);
      if (onRefreshBreaks) onRefreshBreaks();

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([100, 50, 100]);
      }

      setTimeout(() => {
        setBreakLoggedRecently(false);
      }, 4000);
    } catch (err) {
      console.error('Break record error:', err);
    } finally {
      setIsLoggingBreak(false);
    }
  };

  // Handle Firebase Cloud Messaging / Browser Push registration (unchanged logic)
  const handleEnablePushNotifications = async () => {
    setPushStatusMsg(null);
    try {
      const targetLocs = subLocations.length > 0 ? subLocations : [currentZone.id];
      const result = await registerFcmDeviceToken(targetLocs, true);
      setNotificationPermission('granted');
      setPushStatusMsg(
        result.method === 'fcm'
          ? 'FCM push token registered for subscribed zones.'
          : 'Browser push alerts enabled for subscribed zones.'
      );
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification('HeatGuard Alerts Active', {
          body: `Monitoring ${targetLocs.join(', ')}. You will receive risk alerts automatically.`,
          icon: '/icon.svg',
        });
      }
    } catch (err: any) {
      setNotificationPermission(
        typeof Notification !== 'undefined' ? Notification.permission : 'denied'
      );
      setPushStatusMsg(err?.message || 'Unable to register browser push notifications.');
    }
  };

  const toggleSubLocation = (locId: string) => {
    setStepError(null);
    setSubLocations((prev) =>
      prev.includes(locId) ? prev.filter((id) => id !== locId) : [...prev, locId]
    );
  };

  const handleNextStep = () => {
    setStepError(null);
    if (formStep === 1) {
      if (!subName.trim()) {
        setStepError(
          lang === 'ta' ? 'உங்கள் பெயரை உள்ளிடவும்.' : 'Please enter your name before continuing.'
        );
        return;
      }
      if (subPhone.trim() && !/^[+\d\s-]{8,16}$/.test(subPhone.trim())) {
        setStepError(
          lang === 'ta'
            ? 'சரியான மொபைல் எண்ணை உள்ளிடவும் (எ.கா. +91xxxxxxxxxx).'
            : 'Enter a valid mobile number (e.g. +91xxxxxxxxxx) or leave blank for push only.'
        );
        return;
      }
      setFormStep(2);
    } else if (formStep === 2) {
      if (subLocations.length === 0) {
        setStepError(
          lang === 'ta'
            ? 'குறைந்தது ஒரு பகுதியைத் தேர்ந்தெடுக்கவும்.'
            : 'Select at least one work location to monitor.'
        );
        return;
      }
      setFormStep(3);
    }
  };

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubFeedback(null);
    setStepError(null);

    if (!firebaseUser) {
      try {
        await signInWithGoogle();
      } catch (err: any) {
        setSubFeedback({ type: 'error', text: err?.message || 'Sign-in cancelled.' });
      }
      return;
    }

    if (!subConsent) {
      setSubFeedback({
        type: 'error',
        text: 'Please grant explicit opt-in consent before subscribing to HeatGuard alerts.',
      });
      return;
    }

    if (subLocations.length === 0) {
      setSubFeedback({ type: 'error', text: 'Select at least one location to monitor.' });
      return;
    }

    setIsSavingSub(true);
    try {
      const saved = await submitWorkerSubscription({
        name: subName.trim() || firebaseUser.displayName || 'HeatGuard Subscriber',
        phone: subPhone.trim(),
        locationIds: subLocations,
        pushEnabled: subPushEnabled,
        smsEnabled: subSmsEnabled,
        consentGranted: subConsent,
        active: subActive,
        minRiskLevel: subMinRisk,
      });
      await saveRecipientToFirestore(saved).catch(() => {});
      setSubFeedback({
        type: 'success',
        text: `Preferences saved for ${saved.locationIds.join(', ')}. You will only receive alerts for your selected locations.`,
      });
    } catch (err: any) {
      setSubFeedback({
        type: 'error',
        text: err?.message || 'Could not save subscription preferences.',
      });
    } finally {
      setIsSavingSub(false);
    }
  };

  const locationOptions =
    monitoredLocations.length > 0
      ? monitoredLocations.map((l) => ({ id: l.locationId, label: l.name }))
      : zones.map((z) => ({ id: z.id, label: z.name }));

  const safetyTips = [
    {
      title: lang === 'ta' ? 'நீரேற்றம்: ஒவ்வொரு 20–30 நிமிடமும் நீர்' : 'Hydrate every 20–30 minutes',
      body:
        lang === 'ta'
          ? 'தாகம் எடுக்கும் முன் குளிர்ந்த நீர், மோர் அல்லது ORS பருகவும். காஃபின் மற்றும் சர்க்கரை பானங்களைத் தவிர்க்கவும்.'
          : 'Drink cool water, buttermilk, or ORS before you feel thirsty. Avoid heavy caffeine or sugary sodas in peak sun.',
      icon: <Droplets className="w-6 h-6 text-sky-600 dark:text-sky-400" strokeWidth={1.75} />,
      badge: lang === 'ta' ? 'நீரேற்றம்' : 'Hydration',
    },
    {
      title: lang === 'ta' ? 'நிழல் ஓய்வு: மணிக்கு 15 நிமிடம்' : 'Shade breaks: 15 min every hour',
      body:
        lang === 'ta'
          ? '12:00 முதல் 16:00 வரை நேரடி வெயிலைத் தவிர்க்கவும். குளிர்ந்த துணியை கழுத்து மற்றும் மணிக்கட்டில் வைக்கவும்.'
          : 'Reduce heavy outdoor effort between 12:00 and 16:00. Cool your neck and wrists with a damp cotton cloth during breaks.',
      icon: <Umbrella className="w-6 h-6 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} />,
      badge: lang === 'ta' ? 'நிழல் பாதுகாப்பு' : 'Shade Protocol',
    },
    {
      title: t.heatExhaustion,
      body:
        lang === 'ta'
          ? 'அதிக வியர்வை, தலைசுற்றல், சோர்வு, தசைப்பிடிப்பு ஏற்பட்டால் உடனே நிழலுக்குச் சென்று குளிர்ந்த நீர் பருகவும்.'
          : 'Heavy sweating, dizziness, weakness, or cramps: stop work immediately, move to shade, loosen clothing, and sip cool water.',
      icon: <ShieldAlert className="w-6 h-6 text-amber-600 dark:text-amber-400" strokeWidth={1.75} />,
      badge: lang === 'ta' ? 'எச்சரிக்கை அறிகுறி' : 'Warning Signs',
    },
    {
      title: t.heatStroke,
      body:
        lang === 'ta'
          ? 'வியர்வை நின்று சிவந்த சூடான தோல், குழப்பம் அல்லது மயக்கம் ஏற்பட்டால் உடனே 108 அவசர ஊர்தியை அழைத்து குளிர்ந்த நீர் தெளிக்கவும்.'
          : 'Hot dry skin, confusion, slurred speech, or fainting is a medical emergency. Call 108 immediately and cool the body with water.',
      icon: <AlertOctagon className="w-6 h-6 text-red-600 dark:text-red-400" strokeWidth={1.75} />,
      badge: lang === 'ta' ? 'அவசரம் 108' : 'Emergency 108',
    },
  ];

  const activeTip = safetyTips[tipIndex];

  const permissionStatus =
    notificationPermission === 'granted'
      ? {
          label: lang === 'ta' ? 'இயக்கப்பட்டது' : 'Enabled',
          cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700',
        }
      : notificationPermission === 'denied'
        ? {
            label: lang === 'ta' ? 'மறுக்கப்பட்டது' : 'Blocked in browser',
            cls: 'bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-200 border-red-300 dark:border-red-700',
          }
        : {
            label: lang === 'ta' ? 'இயக்கப்படவில்லை' : 'Not enabled',
            cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 border-amber-300 dark:border-amber-700',
          };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-28 space-y-6">
      {/* Page Title */}
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--hg-text)] flex items-center gap-2.5">
          <Bell className="w-6 h-6 text-[#1B2340] dark:text-amber-300 shrink-0" strokeWidth={1.75} />
          <span>{t.alertsTitle}</span>
        </h2>
        <p className="text-sm text-[var(--hg-text-muted)] mt-1">
          {lang === 'ta'
            ? 'அதிகாரப்பூர்வ எச்சரிக்கைகள், ஓய்வு பதிவு மற்றும் தனிப்பயன் அறிவிப்புகள்'
            : 'Live heat advisories, break logging, safety guidance, and alert sign-up'}
        </p>
      </div>

      {/* Live Foreground FCM Banner */}
      {foregroundBanner && (
        <div
          role="alert"
          className="rounded-2xl bg-red-600 text-white p-4 shadow-lg flex items-start justify-between gap-3"
        >
          <div className="space-y-1 text-sm">
            <div className="font-extrabold uppercase tracking-wider">{foregroundBanner.title}</div>
            <p>{foregroundBanner.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setForegroundBanner(null)}
            className="min-h-[44px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Two-column Desktop Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Active Alert Cards + Multi-Step Sign-Up Form */}
        <div className="lg:col-span-7 space-y-6 min-w-0">
          {/* 1. Active Severity Alert Cards */}
          <section className="space-y-3" aria-label="Active heat alerts">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)]">
              {lang === 'ta' ? 'செயலில் உள்ள வெப்ப எச்சரிக்கைகள்' : 'Active Heat Advisories'}
            </h3>

            {alerts.length === 0 ? (
              <Card className="text-center py-8 space-y-2">
                <ShieldCheck className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" strokeWidth={1.75} />
                <p className="text-base font-bold text-[var(--hg-text)]">
                  {lang === 'ta'
                    ? 'தற்போது அவசர வெப்ப எச்சரிக்கை இல்லை.'
                    : 'No active heat warnings right now.'}
                </p>
                <p className="text-sm text-[var(--hg-text-muted)]">
                  {lang === 'ta'
                    ? 'நிலைமை மாறினால் உடனே இங்கு அறிவிக்கப்படும்.'
                    : 'New GCC advisories will appear here as soon as risk rises.'}
                </p>
              </Card>
            ) : (
              alerts.map((alert) => {
                const token = getRiskToken(alert.level);
                return (
                  <article
                    key={alert.id}
                    className={`rounded-[18px] p-5 border space-y-3 ${token.cardTintClass} ${token.borderAccentClass}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <RiskBadge risk={alert.level} lang={lang} />
                        <span className="text-sm font-extrabold text-[var(--hg-text)]">
                          {alert.zone_name}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--hg-text-muted)] tabular-nums">
                        <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
                        {new Date(alert.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <p className="text-base font-semibold text-[var(--hg-text)] leading-relaxed">
                      {lang === 'ta' ? alert.message_ta : alert.message}
                    </p>

                    <div className="pt-2.5 border-t border-[var(--hg-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--hg-text-muted)]">
                      <span>{alert.sent_by}</span>
                      <span className="font-extrabold text-[var(--hg-text)] tabular-nums">
                        Feels like: {alert.heat_index}°C
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </section>

          {/* 2. Multi-Step Alert Sign-Up Form with Progress Dots, Inline Validation & Clear Consent */}
          <Card as="section" className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[var(--hg-text)] flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.75} />
                  <span>
                    {lang === 'ta'
                      ? 'பகுதி வாரியான எச்சரிக்கை பதிவு'
                      : 'Location Heat Alert Sign-Up'}
                  </span>
                </h3>
                <p className="text-sm text-[var(--hg-text-muted)] mt-0.5">
                  {lang === 'ta'
                    ? 'தேர்ந்தெடுத்த பகுதிகளுக்கு மட்டும் SMS & Push எச்சரிக்கை பெறுங்கள்.'
                    : 'Choose your work areas and risk threshold. Pause anytime.'}
                </p>
              </div>

              {firebaseUser ? (
                <div className="flex items-center gap-2 text-xs bg-[var(--hg-surface-muted)] px-3 py-2 rounded-xl border border-[var(--hg-border)]">
                  <span className="font-bold text-emerald-700 dark:text-emerald-400 truncate max-w-[160px]">
                    {firebaseUser.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => signOutFirebase()}
                    aria-label="Sign out"
                    title="Sign out"
                    className="p-1 text-[var(--hg-text-muted)] hover:text-[var(--hg-text)] cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => signInWithGoogle()}
                  className="min-h-[48px] px-4 rounded-xl bg-[#1B2340] hover:bg-[#263159] dark:bg-amber-400 dark:text-[#1B2340] text-white text-sm font-extrabold cursor-pointer transition"
                >
                  Sign in with Google
                </button>
              )}
            </div>

            {/* Progress Dots */}
            <div className="flex items-center justify-between gap-2 pt-1" aria-label="Form progress">
              {[
                { step: 1 as const, label: lang === 'ta' ? 'விவரம்' : 'Contact' },
                { step: 2 as const, label: lang === 'ta' ? 'பகுதிகள்' : 'Areas' },
                { step: 3 as const, label: lang === 'ta' ? 'ஒப்புதல்' : 'Consent' },
              ].map((s, idx) => {
                const active = formStep === s.step;
                const completed = formStep > s.step;
                return (
                  <React.Fragment key={s.step}>
                    <button
                      type="button"
                      onClick={() => {
                        setStepError(null);
                        setFormStep(s.step);
                      }}
                      className="flex items-center gap-2 min-h-[40px] cursor-pointer"
                    >
                      <span
                        className={`h-8 w-8 rounded-full text-xs font-extrabold flex items-center justify-center border transition ${
                          completed
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : active
                              ? 'bg-[#1B2340] text-white border-[#1B2340] dark:bg-amber-400 dark:text-[#1B2340] dark:border-amber-400'
                              : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-muted)] border-[var(--hg-border)]'
                        }`}
                      >
                        {completed ? <Check className="w-4 h-4" /> : s.step}
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          active ? 'text-[var(--hg-text)]' : 'text-[var(--hg-text-muted)]'
                        }`}
                      >
                        {s.label}
                      </span>
                    </button>
                    {idx < 2 && (
                      <div
                        className={`flex-1 h-1 rounded-full ${
                          formStep > s.step ? 'bg-emerald-600' : 'bg-[var(--hg-border)]'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            <form onSubmit={handleSaveSubscription} className="space-y-4">
              {/* Step 1: Name & Phone */}
              {formStep === 1 && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="sub-name"
                      className="text-sm font-bold text-[var(--hg-text)] block"
                    >
                      {lang === 'ta' ? 'உங்கள் பெயர்' : 'Your Name'}
                    </label>
                    <input
                      id="sub-name"
                      type="text"
                      placeholder="e.g. Karthik R."
                      value={subName}
                      onChange={(e) => {
                        setStepError(null);
                        setSubName(e.target.value);
                      }}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-base text-[var(--hg-text)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="sub-phone"
                      className="text-sm font-bold text-[var(--hg-text)] block"
                    >
                      {lang === 'ta' ? 'மொபைல் எண் (SMS-க்கு)' : 'Mobile Number (for SMS alerts)'}
                    </label>
                    <input
                      id="sub-phone"
                      type="tel"
                      placeholder="+91 98765 43210"
                      value={subPhone}
                      onChange={(e) => {
                        setStepError(null);
                        setSubPhone(e.target.value);
                      }}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-base text-[var(--hg-text)]"
                    />
                  </div>
                </div>
              )}

              {/* Step 2: Work Locations & Minimum Risk Threshold */}
              {formStep === 2 && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <span className="text-sm font-bold text-[var(--hg-text)] block">
                      {lang === 'ta' ? 'பணிப் பகுதிகளைத் தேர்வு செய்க:' : 'Select your work areas:'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {locationOptions.map((loc) => {
                        const selected = subLocations.includes(loc.id);
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => toggleSubLocation(loc.id)}
                            aria-pressed={selected}
                            className={`min-h-[44px] px-3.5 rounded-xl text-sm font-bold border transition cursor-pointer ${
                              selected
                                ? 'bg-[#1B2340] text-white border-[#1B2340] dark:bg-amber-400 dark:text-[#1B2340] dark:border-amber-400'
                                : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-secondary)] border-[var(--hg-border)]'
                            }`}
                          >
                            {loc.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="sub-min-risk"
                      className="text-sm font-bold text-[var(--hg-text)] block"
                    >
                      {lang === 'ta' ? 'எச்சரிக்கை நிலை' : 'Alert threshold'}
                    </label>
                    <select
                      id="sub-min-risk"
                      value={subMinRisk}
                      onChange={(e) =>
                        setSubMinRisk(e.target.value as 'moderate' | 'high' | 'extreme')
                      }
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-base font-semibold text-[var(--hg-text)]"
                    >
                      <option value="moderate">Moderate heat and above (32°C+)</option>
                      <option value="high">High heat and above (36°C+)</option>
                      <option value="extreme">Extreme heat only (41°C+)</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Step 3: Channels & Explicit Consent */}
              {formStep === 3 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="min-h-[48px] px-3.5 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-center gap-2.5 text-sm font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={subPushEnabled}
                        onChange={(e) => setSubPushEnabled(e.target.checked)}
                        className="h-5 w-5 accent-[#1B2340] dark:accent-amber-400"
                      />
                      <span>Push Alerts</span>
                    </label>
                    <label className="min-h-[48px] px-3.5 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-center gap-2.5 text-sm font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={subSmsEnabled}
                        onChange={(e) => setSubSmsEnabled(e.target.checked)}
                        className="h-5 w-5 accent-[#1B2340] dark:accent-amber-400"
                      />
                      <span>SMS Alerts</span>
                    </label>
                    <label className="min-h-[48px] px-3.5 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-center gap-2.5 text-sm font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={subActive}
                        onChange={(e) => setSubActive(e.target.checked)}
                        className="h-5 w-5 accent-[#1B2340] dark:accent-amber-400"
                      />
                      <span>Active</span>
                    </label>
                  </div>

                  <label className="flex items-start gap-3 p-4 rounded-2xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border-strong)] text-sm text-[var(--hg-text)] cursor-pointer leading-relaxed">
                    <input
                      type="checkbox"
                      checked={subConsent}
                      onChange={(e) => {
                        setStepError(null);
                        setSubConsent(e.target.checked);
                      }}
                      className="h-5 w-5 mt-0.5 shrink-0 accent-[#1B2340] dark:accent-amber-400"
                    />
                    <span>
                      I explicitly opt in to receive Chennai Heat Guard warnings and safety instructions via my selected channels for my chosen areas only.
                    </span>
                  </label>
                </div>
              )}

              {/* Inline Step Validation Error */}
              {stepError && (
                <div
                  role="alert"
                  className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-700 text-sm font-semibold text-red-900 dark:text-red-200 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{stepError}</span>
                </div>
              )}

              {/* API Save Feedback */}
              {subFeedback && (
                <div
                  role="status"
                  className={`px-4 py-3 rounded-xl text-sm font-semibold border ${
                    subFeedback.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                      : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200'
                  }`}
                >
                  {subFeedback.text}
                </div>
              )}

              {/* Step Navigation Buttons */}
              <div className="flex items-center justify-between gap-3 pt-2">
                {formStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStepError(null);
                      setFormStep((prev) => (prev === 3 ? 2 : 1));
                    }}
                    className="min-h-[48px] px-4 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-bold text-[var(--hg-text)] cursor-pointer transition"
                  >
                    {lang === 'ta' ? 'முந்தையது' : 'Back'}
                  </button>
                ) : (
                  <span />
                )}

                {formStep < 3 ? (
                  <button
                    type="button"
                    onClick={handleNextStep}
                    className="min-h-[48px] px-6 rounded-xl bg-[#1B2340] hover:bg-[#263159] dark:bg-amber-400 dark:text-[#1B2340] text-white text-sm font-extrabold cursor-pointer transition"
                  >
                    {lang === 'ta' ? 'அடுத்து' : 'Continue'}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={isSavingSub}
                    className="flex-1 sm:flex-none min-h-[48px] px-6 rounded-xl bg-[#1B2340] hover:bg-[#263159] dark:bg-amber-400 dark:text-[#1B2340] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {!firebaseUser
                        ? 'Sign in with Google to Save'
                        : isSavingSub
                          ? 'Saving Preferences...'
                          : 'Save Alert Preferences'}
                    </span>
                  </button>
                )}
              </div>
            </form>
          </Card>
        </div>

        {/* RIGHT COLUMN (5 cols): Large "I Took a Break" Card + Enable Alerts Card + Safety Tips Carousel + 108 Emergency */}
        <div className="lg:col-span-5 space-y-6 min-w-0">
          {/* 3. Large Friendly "I Took a Break" Action Card */}
          <section className="rounded-[20px] p-6 bg-gradient-to-br from-[#1B2340] via-[#232F54] to-[#133A2E] text-white shadow-lg border border-white/10 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-emerald-200">
                  <Coffee className="w-3.5 h-3.5" strokeWidth={2} />
                  {lang === 'ta' ? '15 நிமிட நிழல் ஓய்வு' : '15-Min Shaded Rest'}
                </span>
                <h3 className="text-xl font-extrabold leading-snug">
                  {lang === 'ta'
                    ? 'இடைவேளை எடுத்து நீரேற்றம் செய்யுங்கள்'
                    : 'Take a Break & Rehydrate'}
                </h3>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {lang === 'ta'
                    ? 'மணிக்கு 15 நிமிடம் நிழலில் ஓய்வெடுப்பது வெப்ப பக்கவாதத்தைத் தடுக்கிறது.'
                    : 'Resting in shade for 15 minutes every hour lowers core body heat safely.'}
                </p>
              </div>

              <div className="text-right shrink-0 bg-white/10 rounded-2xl px-4 py-3 border border-white/15 tabular-nums">
                <span className="text-4xl font-extrabold block leading-none">{todayBreakCount}</span>
                <span className="text-xs font-semibold text-slate-200 block mt-1">
                  {lang === 'ta' ? 'இன்று' : 'Today'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTakeBreak}
              disabled={isLoggingBreak}
              className={`w-full min-h-[56px] px-5 rounded-2xl text-base font-extrabold shadow-md flex items-center justify-center gap-2.5 transition active:scale-[0.99] cursor-pointer disabled:opacity-60 ${
                breakLoggedRecently
                  ? 'bg-emerald-500 text-white'
                  : 'bg-amber-400 hover:bg-amber-300 text-[#1B2340]'
              }`}
            >
              {breakLoggedRecently ? (
                <>
                  <CheckCircle2 className="w-5 h-5" strokeWidth={2.2} />
                  <span>{t.tookBreakSuccess}</span>
                </>
              ) : (
                <>
                  <Coffee className="w-5 h-5" strokeWidth={2.2} />
                  <span>{t.takeBreakBtn}</span>
                </>
              )}
            </button>
          </section>

          {/* 4. Enable Alerts Card with Live Permission Status */}
          <Card className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-[var(--hg-surface-muted)] text-[#1B2340] dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[var(--hg-text)]">
                    {lang === 'ta' ? 'வெப்ப எச்சரிக்கை அறிவிப்புகள்' : 'Enable Push Alerts'}
                  </h3>
                  <p className="text-sm text-[var(--hg-text-muted)] mt-0.5">
                    {lang === 'ta'
                      ? 'ஆபத்து அதிகரிக்கும் போது உடனடி அறிவிப்பு பெறுங்கள்.'
                      : 'Get instant alerts when heat risk escalates in your area.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--hg-border)]">
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${permissionStatus.cls}`}
              >
                {permissionStatus.label}
              </span>

              <button
                type="button"
                onClick={handleEnablePushNotifications}
                className="min-h-[48px] px-4 rounded-xl bg-[#1B2340] hover:bg-[#263159] dark:bg-amber-400 dark:text-[#1B2340] text-white text-sm font-extrabold cursor-pointer transition"
              >
                {notificationPermission === 'granted'
                  ? t.notificationsActive
                  : t.enableNotifications}
              </button>
            </div>

            {pushStatusMsg && (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {pushStatusMsg}
              </p>
            )}
          </Card>

          {/* 5. Safety-Tips Carousel + 108 Emergency CTA */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-5 h-5 text-red-600 dark:text-red-400" strokeWidth={1.75} />
                <h3 className="text-base font-extrabold text-[var(--hg-text)]">
                  {lang === 'ta' ? 'பாதுகாப்பு வழிகாட்டி' : 'Heat Safety Tips'}
                </h3>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setTipIndex((prev) => (prev - 1 + safetyTips.length) % safetyTips.length)
                  }
                  aria-label="Previous safety tip"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] flex items-center justify-center text-[var(--hg-text)] cursor-pointer transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTipIndex((prev) => (prev + 1) % safetyTips.length)}
                  aria-label="Next safety tip"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] flex items-center justify-center text-[var(--hg-text)] cursor-pointer transition"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Active Carousel Slide */}
            <div className="rounded-2xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] p-4 space-y-2.5 min-h-[144px]">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-[var(--hg-surface)] border border-[var(--hg-border)] flex items-center justify-center shrink-0">
                  {activeTip.icon}
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block">
                    {activeTip.badge}
                  </span>
                  <h4 className="text-base font-extrabold text-[var(--hg-text)] leading-snug">
                    {activeTip.title}
                  </h4>
                </div>
              </div>
              <p className="text-sm text-[var(--hg-text-secondary)] leading-relaxed">
                {activeTip.body}
              </p>
            </div>

            {/* Carousel Dots */}
            <div className="flex items-center justify-center gap-2" role="tablist" aria-label="Safety tip slides">
              {safetyTips.map((tip, idx) => (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={idx === tipIndex}
                  aria-label={`Tip ${idx + 1}: ${tip.title}`}
                  onClick={() => setTipIndex(idx)}
                  className={`h-2.5 rounded-full transition-all cursor-pointer ${
                    idx === tipIndex
                      ? 'w-7 bg-[#1B2340] dark:bg-amber-400'
                      : 'w-2.5 bg-[var(--hg-border-strong)]'
                  }`}
                />
              ))}
            </div>

            <a
              href="tel:108"
              className="w-full min-h-[52px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm transition"
            >
              <PhoneCall className="w-5 h-5 shrink-0" strokeWidth={2} />
              <span>{t.callEmergency}</span>
            </a>
          </Card>
        </div>
      </div>
    </div>
  );
};
