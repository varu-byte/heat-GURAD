import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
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
import { RollingNumber } from '../ui/RollingNumber';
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

  // Safety Tips Carousel & Progressive Disclosure state
  const [tipIndex, setTipIndex] = useState<number>(0);
  const [showAlertSetup, setShowAlertSetup] = useState<boolean>(false);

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
          ? 'மதியம் 12 முதல் மாலை 4 மணி வரை நேரடி வெயிலைத் தவிர்க்கவும். குளிர்ந்த துணியை கழுத்து மற்றும் மணிக்கட்டில் வைக்கவும்.'
          : 'Reduce heavy outdoor effort between 12 PM and 4 PM. Cool your neck and wrists with a damp cotton cloth during breaks.',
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
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-5 sm:py-8 pb-[calc(7.5rem+env(safe-area-inset-bottom))] lg:pb-12 space-y-7 sm:space-y-8">
      {/* Page Title */}
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--hg-text)] flex items-center gap-2.5">
          <Bell className="w-6 h-6 text-[#D95D39] dark:text-[#F28F5E] shrink-0" strokeWidth={1.85} aria-hidden="true" />
          <span>{t.alertsTitle}</span>
        </h2>
        <p className="text-sm text-[var(--hg-text-muted)] mt-1">
          {lang === 'ta'
            ? 'நிழல் ஓய்வு பதிவு, செயலில் உள்ள வெப்ப எச்சரிக்கைகள் மற்றும் 108 உதவி'
            : 'Log shaded rest breaks, review active heat warnings, and manage alert delivery'}
        </p>
      </div>

      {/* Live Foreground FCM Banner */}
      {foregroundBanner && (
        <div
          role="alert"
          className="rounded-[14px] bg-[#B91C1C] text-white p-4 shadow-sm flex items-start justify-between gap-3"
        >
          <div className="space-y-1 text-sm">
            <div className="font-extrabold uppercase tracking-wider">{foregroundBanner.title}</div>
            <p>{foregroundBanner.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setForegroundBanner(null)}
            className="min-h-[44px] px-3 rounded-[10px] bg-white/15 hover:bg-white/25 text-xs font-bold shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TOP FOCAL ROW: 15-Min Break Card (Primary) + Active Advisories & 108 Emergency */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* PRIMARY FOCAL CARD (6 cols): Bay Teal "Take a Break & Rehydrate" */}
        <section className="lg:col-span-6 rounded-[14px] p-6 bg-[#0B3B3C] text-white shadow-sm border border-white/12 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/15 px-3 py-1 text-xs font-bold text-[#F7A57B]">
                <Coffee className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                {lang === 'ta' ? '15 நிமிட நிழல் ஓய்வு' : '15-Min Shaded Rest'}
              </span>
              <h3 className="text-xl font-extrabold leading-snug">
                {lang === 'ta'
                  ? 'இடைவேளை எடுத்து நீரேற்றம் செய்யுங்கள்'
                  : 'Take a Break & Rehydrate'}
              </h3>
              <p className="text-sm text-teal-100/90 leading-relaxed">
                {lang === 'ta'
                  ? 'மணிக்கு 15 நிமிடம் நிழலில் ஓய்வெடுப்பது வெப்ப பக்கவாதத்தைத் தடுக்கிறது.'
                  : 'Resting in shade for 15 minutes every hour lowers core body heat safely.'}
              </p>
            </div>

            <div className="text-right shrink-0 bg-white/10 rounded-[12px] px-4 py-3 border border-white/15 tabular-nums">
              <RollingNumber
                value={todayBreakCount}
                decimals={0}
                className="text-4xl font-extrabold block leading-none"
              />
              <span className="text-xs font-semibold text-teal-100/85 block mt-1">
                {lang === 'ta' ? 'இன்று' : 'Today'}
              </span>
            </div>
          </div>

          <motion.button
            type="button"
            onClick={handleTakeBreak}
            disabled={isLoggingBreak}
            whileTap={{ scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 450, damping: 28 }}
            className={`w-full min-h-[54px] px-5 rounded-[10px] text-base font-extrabold shadow-sm flex items-center justify-center gap-2.5 transition-colors duration-200 cursor-pointer disabled:opacity-60 ${
              breakLoggedRecently
                ? 'bg-[#15803D] text-white'
                : 'bg-[#D95D39] hover:bg-[#C24E2D] text-white'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              {breakLoggedRecently ? (
                <motion.span
                  key="logged"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                  className="inline-flex items-center gap-2"
                >
                  <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                  <span>{t.tookBreakSuccess}</span>
                </motion.span>
              ) : (
                <motion.span
                  key="ready"
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.16 }}
                  className="inline-flex items-center gap-2"
                >
                  <Coffee className="w-5 h-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                  <span>{t.takeBreakBtn}</span>
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        </section>

        {/* ACTIVE ADVISORIES + EMERGENCY 108 STRIP (6 cols) */}
        <div className="lg:col-span-6 space-y-4 min-w-0">
          <section className="space-y-3" aria-label="Active heat alerts">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)]">
              {lang === 'ta' ? 'செயலில் உள்ள வெப்ப எச்சரிக்கைகள்' : 'Active Heat Advisories'}
            </h3>

            {alerts.length === 0 ? (
              <Card className="py-7 px-5 flex items-center gap-4">
                <div className="h-11 w-11 rounded-[10px] bg-emerald-50 dark:bg-emerald-950/50 text-[#15803D] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6" strokeWidth={1.85} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-extrabold text-[var(--hg-text)]">
                    {lang === 'ta'
                      ? 'தற்போது அவசர வெப்ப எச்சரிக்கை இல்லை.'
                      : 'No active heat warnings right now.'}
                  </p>
                  <p className="text-sm text-[var(--hg-text-muted)] mt-0.5">
                    {lang === 'ta'
                      ? 'நிலைமை மாறினால் உடனே இங்கு அறிவிக்கப்படும்.'
                      : 'New heat advisories will appear here as soon as risk rises.'}
                  </p>
                </div>
              </Card>
            ) : (
              alerts.map((alert) => {
                const token = getRiskToken(alert.level);
                return (
                  <article
                    key={alert.id}
                    className={`rounded-[14px] p-5 border space-y-3 ${token.cardTintClass}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <RiskBadge risk={alert.level} lang={lang} />
                        <span className="text-sm font-extrabold text-[var(--hg-text)]">
                          {alert.zone_name}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--hg-text-muted)] tabular-nums">
                        <Clock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        {new Date(alert.timestamp).toLocaleTimeString([], {
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        })}
                      </span>
                    </div>

                    <p className="text-sm sm:text-base font-semibold text-[var(--hg-text)] leading-relaxed">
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

          {/* Compact 108 Heat-Stroke Emergency Strip */}
          <a
            href="tel:108"
            className="w-full min-h-[54px] px-5 py-3 rounded-[12px] bg-[#B91C1C] hover:bg-[#991B1B] text-white font-extrabold text-sm sm:text-base flex items-center justify-between gap-3 shadow-xs transition"
          >
            <span className="inline-flex items-center gap-2.5">
              <PhoneCall className="w-5 h-5 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>{t.callEmergency}</span>
            </span>
            <span className="text-xs font-bold bg-white/15 px-2.5 py-1 rounded-full whitespace-nowrap">
              {lang === 'ta' ? 'அவசரம்' : '24/7 Free'}
            </span>
          </a>
        </div>
      </div>

      {/* SECOND ROW: Calm Safety Tips Carousel + Progressive Disclosure for Alert Delivery & Sign-Up */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* Safety Tips Carousel (6 cols) */}
        <Card className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HeartPulse className="w-5 h-5 text-[#B91C1C] dark:text-red-400" strokeWidth={1.75} aria-hidden="true" />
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
                className="min-h-[44px] min-w-[44px] rounded-[10px] bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] flex items-center justify-center text-[var(--hg-text)] cursor-pointer transition"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setTipIndex((prev) => (prev + 1) % safetyTips.length)}
                aria-label="Next safety tip"
                className="min-h-[44px] min-w-[44px] rounded-[10px] bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] flex items-center justify-center text-[var(--hg-text)] cursor-pointer transition"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="rounded-[12px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] p-4 min-h-[144px] overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tipIndex}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-2.5"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-[10px] bg-[var(--hg-surface)] border border-[var(--hg-border)] flex items-center justify-center shrink-0">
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
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex items-center justify-center gap-2" role="tablist" aria-label="Safety tip slides">
            {safetyTips.map((tip, idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={idx === tipIndex}
                aria-label={`Tip ${idx + 1}: ${tip.title}`}
                onClick={() => setTipIndex(idx)}
                className={`h-2.5 rounded-full transition-[width,background-color] duration-200 cursor-pointer ${
                  idx === tipIndex
                    ? 'w-7 bg-[var(--hg-action-bg)]'
                    : 'w-2.5 bg-[var(--hg-border-strong)]'
                }`}
              />
            ))}
          </div>
        </Card>

        {/* Progressive Disclosure: Push & Area Alert Sign-Up (6 cols) */}
        <div className="lg:col-span-6 space-y-4 min-w-0">
          {/* Quick Push Alerts Card */}
          <Card className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="h-10 w-10 rounded-[10px] bg-[var(--hg-surface-muted)] text-[var(--hg-link)] flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-[var(--hg-text)]">
                    {lang === 'ta' ? 'உடனடி அறிவிப்புகள்' : 'Browser Push Alerts'}
                  </h3>
                  <p className="text-sm text-[var(--hg-text-muted)] mt-0.5">
                    {lang === 'ta'
                      ? 'ஆபத்து அதிகரிக்கும் போது உடனடி அறிவிப்பு பெறுங்கள்.'
                      : 'Get instant alerts when heat risk rises in your area.'}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${permissionStatus.cls}`}
              >
                {permissionStatus.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--hg-border)]">
              <button
                type="button"
                onClick={handleEnablePushNotifications}
                className="min-h-[46px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-extrabold cursor-pointer transition"
              >
                {notificationPermission === 'granted'
                  ? t.notificationsActive
                  : t.enableNotifications}
              </button>

              <button
                type="button"
                onClick={() => setShowAlertSetup((v) => !v)}
                aria-expanded={showAlertSetup}
                className="min-h-[46px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] text-[var(--hg-text)] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <MapPin className="w-4 h-4 text-[var(--hg-link)] shrink-0" strokeWidth={1.85} aria-hidden="true" />
                <span>
                  {lang === 'ta' ? 'பகுதி SMS / எச்சரிக்கை அமைப்பு' : 'Customize area SMS & alerts'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                    showAlertSetup ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {pushStatusMsg && (
              <p className="text-xs font-semibold text-[#15803D] dark:text-emerald-400">
                {pushStatusMsg}
              </p>
            )}
          </Card>

          {/* Expandable Multi-Step Area Alert Sign-Up Form */}
          {showAlertSetup && (
            <Card as="section" className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-[var(--hg-text)] flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-[#D95D39] dark:text-[#F28F5E] shrink-0" strokeWidth={1.75} />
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
                  <div className="flex items-center gap-2 text-xs bg-[var(--hg-surface-muted)] px-3 py-2 rounded-[10px] border border-[var(--hg-border)]">
                    <span className="font-bold text-[#15803D] dark:text-emerald-400 truncate max-w-[160px]">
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
                    className="min-h-[46px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-extrabold cursor-pointer transition"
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
                              ? 'bg-[#15803D] text-white border-[#15803D]'
                              : active
                                ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] border-[var(--hg-action-bg)]'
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
                            formStep > s.step ? 'bg-[#15803D]' : 'bg-[var(--hg-border)]'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              <form onSubmit={handleSaveSubscription} className="space-y-4">
                {formStep === 1 && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label htmlFor="sub-name" className="text-sm font-bold text-[var(--hg-text)] block">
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
                        className="w-full min-h-[48px] px-4 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-base text-[var(--hg-text)]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="sub-phone" className="text-sm font-bold text-[var(--hg-text)] block">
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
                        className="w-full min-h-[48px] px-4 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-base text-[var(--hg-text)]"
                      />
                    </div>
                  </div>
                )}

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
                              className={`min-h-[44px] px-3.5 rounded-[10px] text-sm font-bold border transition cursor-pointer ${
                                selected
                                  ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] border-[var(--hg-action-bg)]'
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
                      <label htmlFor="sub-min-risk" className="text-sm font-bold text-[var(--hg-text)] block">
                        {lang === 'ta' ? 'எச்சரிக்கை நிலை' : 'Alert threshold'}
                      </label>
                      <select
                        id="sub-min-risk"
                        value={subMinRisk}
                        onChange={(e) =>
                          setSubMinRisk(e.target.value as 'moderate' | 'high' | 'extreme')
                        }
                        className="w-full min-h-[48px] px-4 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-base font-semibold text-[var(--hg-text)]"
                      >
                        <option value="moderate">Moderate heat and above (32°C+)</option>
                        <option value="high">High heat and above (36°C+)</option>
                        <option value="extreme">Extreme heat only (41°C+)</option>
                      </select>
                    </div>
                  </div>
                )}

                {formStep === 3 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="min-h-[48px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-center gap-2.5 text-sm font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={subPushEnabled}
                          onChange={(e) => setSubPushEnabled(e.target.checked)}
                          className="h-5 w-5 accent-[var(--hg-action-bg)]"
                        />
                        <span>Push Alerts</span>
                      </label>
                      <label className="min-h-[48px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-center gap-2.5 text-sm font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={subSmsEnabled}
                          onChange={(e) => setSubSmsEnabled(e.target.checked)}
                          className="h-5 w-5 accent-[var(--hg-action-bg)]"
                        />
                        <span>SMS Alerts</span>
                      </label>
                      <label className="min-h-[48px] px-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-center gap-2.5 text-sm font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={subActive}
                          onChange={(e) => setSubActive(e.target.checked)}
                          className="h-5 w-5 accent-[var(--hg-action-bg)]"
                        />
                        <span>Active</span>
                      </label>
                    </div>

                    <label className="flex items-start gap-3 p-4 rounded-[12px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border-strong)] text-sm text-[var(--hg-text)] cursor-pointer leading-relaxed">
                      <input
                        type="checkbox"
                        checked={subConsent}
                        onChange={(e) => {
                          setStepError(null);
                          setSubConsent(e.target.checked);
                        }}
                        className="h-5 w-5 mt-0.5 shrink-0 accent-[var(--hg-action-bg)]"
                      />
                      <span>
                        I explicitly opt in to receive Chennai Heat Guard warnings and safety instructions via my selected channels for my chosen areas only.
                      </span>
                    </label>
                  </div>
                )}

                {stepError && (
                  <div
                    role="alert"
                    className="px-4 py-3 rounded-[10px] bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-700 text-sm font-semibold text-red-900 dark:text-red-200 flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{stepError}</span>
                  </div>
                )}

                {subFeedback && (
                  <div
                    role="status"
                    className={`px-4 py-3 rounded-[10px] text-sm font-semibold border ${
                      subFeedback.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                        : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200'
                    }`}
                  >
                    {subFeedback.text}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 pt-2">
                  {formStep > 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setStepError(null);
                        setFormStep((prev) => (prev === 3 ? 2 : 1));
                      }}
                      className="min-h-[48px] px-4 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-bold text-[var(--hg-text)] cursor-pointer transition"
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
                      className="min-h-[48px] px-6 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-extrabold cursor-pointer transition"
                    >
                      {lang === 'ta' ? 'அடுத்து' : 'Continue'}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={isSavingSub}
                      className="flex-1 sm:flex-none min-h-[48px] px-6 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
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
          )}
        </div>
      </div>
    </div>
  );
};
