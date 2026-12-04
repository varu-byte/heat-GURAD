import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LocateFixed,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Thermometer,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Language } from '../../types';
import {
  isFirebaseConfigured,
  mapAppZoneToSignUpArea,
  ONBOARDING_STORAGE_KEY,
  SavedDeviceLocation,
  saveOwnUserProfile,
  setHeatNotifyPreference,
  setSavedDeviceLocation,
  SIGNUP_AREAS,
  SignUpAreaId,
  UserProfileDoc,
} from '../../firebase';
import { findNearestArea, getUserLocation } from '../../services/location';
import { requestHeatNotificationPermission } from '../../utils/heatNotifications';
import { Card } from '../ui';

interface SignUpScreenProps {
  initialLang: Language;
  onChangeLang: (lang: Language) => void;
  onComplete: (
    uid: string,
    profile: UserProfileDoc,
    savedLocation: SavedDeviceLocation | null
  ) => void;
}

interface FieldErrors {
  name?: string;
  phone?: string;
  email?: string;
  zone?: string;
  lang?: string;
  consent?: string;
}

const PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function validateFields(
  values: {
    name: string;
    phoneDigits: string;
    email: string;
    zone: SignUpAreaId | '';
    lang: Language;
    consent: boolean;
  },
  lang: Language
): FieldErrors {
  const errors: FieldErrors = {};
  const trimmedName = values.name.trim();

  if (!trimmedName) {
    errors.name = lang === 'ta' ? 'உங்கள் பெயரை உள்ளிடவும்.' : 'Please enter your name.';
  } else if (trimmedName.length < 2 || trimmedName.length > 80) {
    errors.name =
      lang === 'ta'
        ? 'பெயர் 2 முதல் 80 எழுத்துகளுக்குள் இருக்க வேண்டும்.'
        : 'Name must be between 2 and 80 characters.';
  }

  const digits = values.phoneDigits.trim();
  if (!digits) {
    errors.phone =
      lang === 'ta' ? '10 இலக்க மொபைல் எண்ணை உள்ளிடவும்.' : 'Please enter your 10-digit mobile number.';
  } else if (!PHONE_REGEX.test(digits)) {
    errors.phone =
      lang === 'ta'
        ? '6-9 இல் தொடங்கும் சரியான 10 இலக்க எண்ணை உள்ளிடவும்.'
        : 'Enter exactly 10 digits starting with 6, 7, 8, or 9.';
  }

  const trimmedEmail = values.email.trim();
  if (!trimmedEmail) {
    errors.email =
      lang === 'ta' ? 'மின்னஞ்சல் முகவரியை உள்ளிடவும்.' : 'Please enter your email address.';
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email =
      lang === 'ta' ? 'சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்.' : 'Enter a valid email address (e.g. name@example.com).';
  }

  const validAreaIds = SIGNUP_AREAS.map((a) => a.id);
  if (!values.zone || !validAreaIds.includes(values.zone as SignUpAreaId)) {
    errors.zone = lang === 'ta' ? 'ஒரு பகுதியைத் தேர்வு செய்யவும்.' : 'Please select your area.';
  }

  if (values.lang !== 'en' && values.lang !== 'ta') {
    errors.lang = lang === 'ta' ? 'மொழியைத் தேர்வு செய்யவும்.' : 'Please choose a language.';
  }

  if (!values.consent) {
    errors.consent =
      lang === 'ta'
        ? 'தொடர ஒப்புதல் பெட்டியைத் தேர்ந்தெடுக்கவும்.'
        : 'Please tick the consent box to continue.';
  }

  return errors;
}

export const SignUpScreen: React.FC<SignUpScreenProps> = ({
  initialLang,
  onChangeLang,
  onComplete,
}) => {
  const [name, setName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [email, setEmail] = useState('');
  const [zone, setZone] = useState<SignUpAreaId>('koyambedu');
  const [gpsLocation, setGpsLocation] = useState<SavedDeviceLocation | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [lang, setLang] = useState<Language>(initialLang);
  const [consent, setConsent] = useState(false);

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleDetectCurrentLocation = async () => {
    setLocatingGps(true);
    setGpsError(null);
    try {
      const coords = await getUserLocation();
      const nearest = findNearestArea(coords.lat, coords.lng);
      const mappedZone = mapAppZoneToSignUpArea(nearest.id);
      setZone(mappedZone);
      setGpsLocation({
        lat: coords.lat,
        lng: coords.lng,
        nearestZone: mappedZone,
        savedAt: new Date().toISOString(),
      });
      if (touched.zone) runFieldValidation({ zone: mappedZone });
    } catch {
      setGpsLocation(null);
      setGpsError(
        lang === 'ta'
          ? 'உங்கள் இருப்பிடத்தைக் கண்டறிய முடியவில்லை. கீழே உள்ள பட்டியலில் இருந்து பகுதியைத் தேர்ந்தெடுக்கவும்.'
          : 'Could not read your GPS location. Please choose your area from the dropdown below.'
      );
    } finally {
      setLocatingGps(false);
    }
  };

  const runFieldValidation = (
    override?: Partial<{
      name: string;
      phoneDigits: string;
      email: string;
      zone: SignUpAreaId;
      lang: Language;
      consent: boolean;
    }>
  ) => {
    const next = {
      name,
      phoneDigits,
      email,
      zone,
      lang,
      consent,
      ...override,
    };
    const nextErrors = validateFields(next, next.lang);
    setErrors(nextErrors);
    return nextErrors;
  };

  const handleLanguageChange = (nextLang: Language) => {
    setLang(nextLang);
    onChangeLang(nextLang);
    if (Object.keys(touched).length > 0) {
      runFieldValidation({ lang: nextLang });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setTouched({ name: true, phone: true, email: true, zone: true, lang: true, consent: true });

    const validationErrors = runFieldValidation();
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSaving(true);
    try {
      // Request notification permission inside the user-gesture submit handler
      requestHeatNotificationPermission().catch(() => {});

      const normalizedPhone = `+91${phoneDigits.trim()}`;
      const { uid, profile } = await saveOwnUserProfile({
        name: name.trim(),
        phone: normalizedPhone,
        email: email.trim(),
        zone,
        lang,
        consent: true,
      });

      const finalSavedLoc = gpsLocation ? { ...gpsLocation, nearestZone: zone } : null;
      setSavedDeviceLocation(finalSavedLoc);
      setHeatNotifyPreference(true);

      try {
        localStorage.setItem(ONBOARDING_STORAGE_KEY, uid);
      } catch {
        // Ignore storage errors
      }

      onComplete(uid, profile, finalSavedLoc);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (!isFirebaseConfigured) {
        setSubmitError(
          lang === 'ta'
            ? 'Firebase அமைப்பு இல்லை. .env கோப்பில் VITE_FIREBASE_* மதிப்புகளைச் சேர்த்து மீண்டும் முயற்சிக்கவும்.'
            : 'Firebase is not configured yet. Add your VITE_FIREBASE_* values in .env, restart the app, and try again.'
        );
      } else if (code === 'permission-denied') {
        setSubmitError(
          lang === 'ta'
            ? 'தரவைச் சேமிக்க அனுமதி மறுக்கப்பட்டது. Firebase பாதுகாப்பு விதிகளைச் சரிபார்க்கவும்.'
            : 'Permission denied while saving your profile. Please verify your Firestore security rules and try again.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setSubmitError(
          lang === 'ta'
            ? 'Firebase-இல் Anonymous Sign-In இயக்கப்படவில்லை.'
            : 'Anonymous authentication is not enabled in Firebase Console (Authentication → Sign-in method).'
        );
      } else {
        setSubmitError(
          lang === 'ta'
            ? 'உங்கள் விவரங்களைச் சேமிக்க முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.'
            : 'We could not save your details right now. Please check your connection and try again.'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[var(--hg-bg)] text-[var(--hg-text)] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-lg space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1B2340] text-amber-300 shadow-md mx-auto">
            <Thermometer className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--hg-text)]">
              {lang === 'ta' ? 'சென்னை வெப்பக் காப்பகம்' : 'Chennai Heat Guard'}
            </h1>
            <p className="text-sm sm:text-base text-[var(--hg-text-secondary)]">
              {lang === 'ta'
                ? 'உங்கள் பகுதிக்கான நேரடி வெப்ப எச்சரிக்கைகளைப் பெற பதிவு செய்யுங்கள்.'
                : 'Set up your profile once to receive local heat alerts and safety guidance.'}
            </p>
          </div>
        </div>

        <Card padding="lg" className="space-y-5">
          {!isFirebaseConfigured && (
            <div
              role="status"
              className="rounded-xl p-3.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/70 text-xs sm:text-sm text-amber-950 dark:text-amber-100 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                Add your <code>VITE_FIREBASE_*</code> variables to <code>.env</code> and restart the server to enable live Firebase sign-up.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Language Toggle */}
            <div className="space-y-1.5">
              <span className="text-sm font-bold text-[var(--hg-text)] block">
                {lang === 'ta' ? 'மொழி (Language)' : 'Language'}
              </span>
              <div
                role="group"
                aria-label="Choose language"
                className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)]"
              >
                <button
                  type="button"
                  onClick={() => handleLanguageChange('en')}
                  aria-pressed={lang === 'en'}
                  className={`min-h-[48px] rounded-lg text-sm font-extrabold transition cursor-pointer ${
                    lang === 'en'
                      ? 'bg-[#1B2340] text-white dark:bg-amber-400 dark:text-[#1B2340] shadow-xs'
                      : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => handleLanguageChange('ta')}
                  aria-pressed={lang === 'ta'}
                  className={`min-h-[48px] rounded-lg text-sm font-extrabold transition cursor-pointer ${
                    lang === 'ta'
                      ? 'bg-[#1B2340] text-white dark:bg-amber-400 dark:text-[#1B2340] shadow-xs'
                      : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
                  }`}
                >
                  தமிழ் (Tamil)
                </button>
              </div>
              {touched.lang && errors.lang && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {errors.lang}
                </p>
              )}
            </div>

            {/* Name */}
            <div className="space-y-1.5">
              <label htmlFor="signup-name" className="text-sm font-bold text-[var(--hg-text)] block">
                {lang === 'ta' ? 'முழுப் பெயர்' : 'Full name'}
              </label>
              <div className="relative">
                <UserIcon
                  className="w-4 h-4 text-[var(--hg-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="signup-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  value={name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setName(val);
                    if (touched.name) runFieldValidation({ name: val });
                  }}
                  onBlur={() => {
                    setTouched((prev) => ({ ...prev, name: true }));
                    runFieldValidation();
                  }}
                  aria-invalid={Boolean(touched.name && errors.name)}
                  aria-describedby={touched.name && errors.name ? 'signup-name-error' : undefined}
                  placeholder={lang === 'ta' ? 'எ.கா. கார்த்திக்' : 'e.g. Karthik Sundaram'}
                  className={`w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[var(--hg-surface-muted)] border text-base text-[var(--hg-text)] placeholder:text-[var(--hg-text-muted)] ${
                    touched.name && errors.name
                      ? 'border-red-500 dark:border-red-400'
                      : 'border-[var(--hg-border)]'
                  }`}
                />
              </div>
              {touched.name && errors.name && (
                <p
                  id="signup-name-error"
                  role="alert"
                  className="text-xs font-semibold text-red-600 dark:text-red-400"
                >
                  {errors.name}
                </p>
              )}
            </div>

            {/* Phone with fixed +91 prefix */}
            <div className="space-y-1.5">
              <label htmlFor="signup-phone" className="text-sm font-bold text-[var(--hg-text)] block">
                {lang === 'ta' ? 'மொபைல் எண்' : 'Mobile number'}
              </label>
              <div
                className={`flex items-stretch rounded-xl bg-[var(--hg-surface-muted)] border overflow-hidden ${
                  touched.phone && errors.phone
                    ? 'border-red-500 dark:border-red-400'
                    : 'border-[var(--hg-border)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="px-3.5 flex items-center gap-1.5 bg-[var(--hg-border)]/50 text-sm font-extrabold text-[var(--hg-text)] border-r border-[var(--hg-border)] select-none shrink-0"
                >
                  <Phone className="w-4 h-4 text-[var(--hg-text-muted)]" strokeWidth={1.75} />
                  <span>+91</span>
                </span>
                <input
                  id="signup-phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={phoneDigits}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/\D/g, '').slice(0, 10);
                    setPhoneDigits(cleaned);
                    if (touched.phone) runFieldValidation({ phoneDigits: cleaned });
                  }}
                  onBlur={() => {
                    setTouched((prev) => ({ ...prev, phone: true }));
                    runFieldValidation();
                  }}
                  aria-invalid={Boolean(touched.phone && errors.phone)}
                  aria-describedby={touched.phone && errors.phone ? 'signup-phone-error' : undefined}
                  placeholder="9876543210"
                  className="w-full min-h-[48px] px-3.5 bg-transparent text-base text-[var(--hg-text)] placeholder:text-[var(--hg-text-muted)] focus:outline-none tabular-nums"
                />
              </div>
              {touched.phone && errors.phone && (
                <p
                  id="signup-phone-error"
                  role="alert"
                  className="text-xs font-semibold text-red-600 dark:text-red-400"
                >
                  {errors.phone}
                </p>
              )}
            </div>

            {/* Email */}
            <div className="space-y-1.5">
              <label htmlFor="signup-email" className="text-sm font-bold text-[var(--hg-text)] block">
                {lang === 'ta' ? 'மின்னஞ்சல்' : 'Email address'}
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-[var(--hg-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEmail(val);
                    if (touched.email) runFieldValidation({ email: val });
                  }}
                  onBlur={() => {
                    setTouched((prev) => ({ ...prev, email: true }));
                    runFieldValidation();
                  }}
                  aria-invalid={Boolean(touched.email && errors.email)}
                  aria-describedby={touched.email && errors.email ? 'signup-email-error' : undefined}
                  placeholder="name@example.com"
                  className={`w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[var(--hg-surface-muted)] border text-base text-[var(--hg-text)] placeholder:text-[var(--hg-text-muted)] ${
                    touched.email && errors.email
                      ? 'border-red-500 dark:border-red-400'
                      : 'border-[var(--hg-border)]'
                  }`}
                />
              </div>
              {touched.email && errors.email && (
                <p
                  id="signup-email-error"
                  role="alert"
                  className="text-xs font-semibold text-red-600 dark:text-red-400"
                >
                  {errors.email}
                </p>
              )}
            </div>

            {/* Area Dropdown + Optional Current GPS Location */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="signup-area" className="text-sm font-bold text-[var(--hg-text)]">
                  {lang === 'ta' ? 'பகுதி (Area)' : 'Area'}
                </label>
                <button
                  type="button"
                  onClick={handleDetectCurrentLocation}
                  disabled={locatingGps}
                  className="min-h-[40px] px-3 rounded-xl bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] border border-[var(--hg-border)] text-xs font-extrabold text-[#1B2340] dark:text-amber-300 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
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
                        ? 'தற்போதைய இருப்பிடம்'
                        : 'Use my current location'}
                  </span>
                </button>
              </div>

              {gpsLocation && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate tabular-nums">
                      {lang === 'ta'
                        ? `GPS சேமிக்கப்படும் (${gpsLocation.lat.toFixed(3)}, ${gpsLocation.lng.toFixed(3)})`
                        : `Current GPS will be saved (${gpsLocation.lat.toFixed(3)}, ${gpsLocation.lng.toFixed(3)})`}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setGpsLocation(null)}
                    aria-label="Clear saved GPS location"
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

              <div className="relative">
                <MapPin
                  className="w-4 h-4 text-[var(--hg-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <select
                  id="signup-area"
                  name="zone"
                  value={zone}
                  onChange={(e) => {
                    const val = e.target.value as SignUpAreaId;
                    setZone(val);
                    setGpsLocation(null);
                    if (touched.zone) runFieldValidation({ zone: val });
                  }}
                  onBlur={() => {
                    setTouched((prev) => ({ ...prev, zone: true }));
                    runFieldValidation();
                  }}
                  aria-invalid={Boolean(touched.zone && errors.zone)}
                  className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-base font-semibold text-[var(--hg-text)] cursor-pointer"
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
              {touched.zone && errors.zone && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {errors.zone}
                </p>
              )}
            </div>

            {/* Consent Checkbox */}
            <div className="space-y-1.5 pt-1">
              <label
                htmlFor="signup-consent"
                className="flex items-start gap-3 p-4 rounded-2xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border-strong)] text-sm text-[var(--hg-text)] cursor-pointer leading-relaxed"
              >
                <input
                  id="signup-consent"
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setConsent(checked);
                    setTouched((prev) => ({ ...prev, consent: true }));
                    runFieldValidation({ consent: checked });
                  }}
                  className="h-5 w-5 mt-0.5 shrink-0 accent-[#1B2340] dark:accent-amber-400 cursor-pointer"
                />
                <span>
                  I agree to receive heat alerts and to my details being stored for this purpose
                </span>
              </label>
              {touched.consent && errors.consent && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {errors.consent}
                </p>
              )}
            </div>

            {/* Friendly Submit Error */}
            {submitError && (
              <div
                role="alert"
                className="rounded-xl p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-700 text-sm font-semibold text-red-900 dark:text-red-200 flex items-start gap-2.5"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Sign Up Submit Button — Disabled until Consent is Ticked */}
            <button
              type="submit"
              disabled={!consent || saving}
              className="w-full min-h-[52px] px-5 rounded-xl bg-[#1B2340] hover:bg-[#263159] dark:bg-amber-400 dark:text-[#1B2340] dark:hover:bg-amber-300 text-white text-base font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {saving ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{lang === 'ta' ? 'சேமிக்கப்படுகிறது...' : 'Saving your profile...'}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-5 h-5" strokeWidth={2} />
                  <span>{lang === 'ta' ? 'பதிவு செய்' : 'Sign up'}</span>
                </>
              )}
            </button>
          </form>
        </Card>

        <p className="text-center text-xs text-[var(--hg-text-muted)]">
          {lang === 'ta'
            ? 'உங்கள் தகவல்கள் உங்களுக்கு மட்டுமே அணுகக்கூடியதாகப் பாதுகாப்பாகச் சேமிக்கப்படும். அமைப்புகளில் எப்போது வேண்டுமானாலும் நீக்கலாம்.'
            : 'Your details are stored privately under your device session and can be deleted anytime in Settings.'}
        </p>
      </div>
    </div>
  );
};
