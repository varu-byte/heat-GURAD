import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  ChevronDown,
  Lock,
  MessageSquare,
  Minus,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { AlertHistoryEvent, Language, RiskLevel } from '../../types';
import {
  AiBriefResponse,
  EscalationOverviewResponse,
  LiveDemoSmsResponse,
  fetchAiSituationBrief,
  retryFailedNotifications,
  runMonitoringSweepNow,
  sendLiveDemoSms,
  simulateHeatStep,
} from '../../services/escalationApi';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  commitAlertTransitionTransaction,
} from '../../services/firebase';
import { Card, RiskBadge } from '../ui';

interface SimulationStepDef {
  stepIndex: number;
  label: string;
  targetRisk: RiskLevel;
  previousRisk: RiskLevel;
  airTemp: number;
  humidity: number;
  expectedHi: number;
}

const SIMULATION_SEQUENCE: SimulationStepDef[] = [
  { stepIndex: 0, label: '1. Baseline (LOW)', targetRisk: 'low', previousRisk: 'low', airTemp: 28, humidity: 55, expectedHi: 28.9 },
  { stepIndex: 1, label: '2. Escalate → MODERATE', targetRisk: 'moderate', previousRisk: 'low', airTemp: 30.5, humidity: 58, expectedHi: 33.4 },
  { stepIndex: 2, label: '3. Escalate → HIGH', targetRisk: 'high', previousRisk: 'moderate', airTemp: 33.0, humidity: 55, expectedHi: 37.8 },
  { stepIndex: 3, label: '4. Critical → EXTREME', targetRisk: 'extreme', previousRisk: 'high', airTemp: 36.2, humidity: 65, expectedHi: 51.7 },
  { stepIndex: 4, label: '5. De-escalate → HIGH', targetRisk: 'high', previousRisk: 'extreme', airTemp: 32.5, humidity: 56, expectedHi: 37.0 },
  { stepIndex: 5, label: '6. De-escalate → MODERATE', targetRisk: 'moderate', previousRisk: 'high', airTemp: 30.2, humidity: 57, expectedHi: 32.6 },
  { stepIndex: 6, label: '7. Recovery → LOW', targetRisk: 'low', previousRisk: 'moderate', airTemp: 27.5, humidity: 54, expectedHi: 28.2 },
];

function formatTime12(iso: string | null | undefined): string {
  if (!iso) return 'Initializing';
  try {
    return new Date(iso).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function formatDateTime12(iso: string): string {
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

function statusChipClasses(status: string): string {
  switch (status) {
    case 'sent':
      return 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800';
    case 'simulated':
      return 'bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800';
    case 'partial':
    case 'retrying':
      return 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800';
    case 'failed':
      return 'bg-red-50 text-red-900 border-red-200 dark:bg-red-950/50 dark:text-red-200 dark:border-red-800';
    default:
      return 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-muted)] border-[var(--hg-border)]';
  }
}

interface Props {
  lang: Language;
  overview: EscalationOverviewResponse;
  onRefresh: () => Promise<void>;
  firebaseUser: User | null;
  isAdmin: boolean;
  onSignInAdmin: () => Promise<void>;
}

export const AlertEscalationCenter: React.FC<Props> = ({
  lang,
  overview,
  onRefresh,
  firebaseUser,
  isAdmin,
  onSignInAdmin,
}) => {
  const { stats, settings, locations, states, history, diagnostics } = overview;

  // Progressive disclosure toggles for secondary admin tools
  const [showLiveDemoDrawer, setShowLiveDemoDrawer] = useState(false);
  const [showSimulationDrawer, setShowSimulationDrawer] = useState(false);
  const [showBlazeGuide, setShowBlazeGuide] = useState(false);

  // Action states
  const [isSweeping, setIsSweeping] = useState(false);
  const [isRetryingFailed, setIsRetryingFailed] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // AI Situation Brief
  const [aiBriefLocationId, setAiBriefLocationId] = useState<string>(
    states[0]?.locationId || locations[0]?.locationId || 't-nagar'
  );
  const [aiBrief, setAiBrief] = useState<AiBriefResponse | null>(null);
  const [isLoadingAi, setIsLoadingAi] = useState(false);

  // Live Phone Alert Demo states
  const [demoPhone, setDemoPhone] = useState('');
  const [demoLocationId, setDemoLocationId] = useState<string>(
    locations.find((l) => l.enabled)?.locationId || 't-nagar'
  );
  const [demoRiskLevel, setDemoRiskLevel] = useState<'high' | 'extreme'>('extreme');
  const [demoConsent, setDemoConsent] = useState(false);
  const [isSendingDemoSms, setIsSendingDemoSms] = useState(false);
  const [demoSmsResult, setDemoSmsResult] = useState<LiveDemoSmsResponse | null>(null);
  const [demoSmsError, setDemoSmsError] = useState<string | null>(null);

  // Simulation Mode states
  const [simActive, setSimActive] = useState(false);
  const [simLocationId, setSimLocationId] = useState<string>(
    locations.find((l) => l.enabled)?.locationId || 't-nagar'
  );
  const [simStepIdx, setSimStepIdx] = useState<number>(0);
  const [simPushEnabled, setSimPushEnabled] = useState(true);
  const [simSmsEnabled, setSimSmsEnabled] = useState(true);
  const [simFailSms, setSimFailSms] = useState(false);
  const [simFailPush, setSimFailPush] = useState(false);
  const [simRunning, setSimRunning] = useState(false);
  const [simAutoPlaying, setSimAutoPlaying] = useState(false);
  const [simEvents, setSimEvents] = useState<AlertHistoryEvent[]>([]);
  const [simCurrentRisk, setSimCurrentRisk] = useState<RiskLevel>('low');
  const [simLatestEvent, setSimLatestEvent] = useState<AlertHistoryEvent | null>(null);

  // History Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLocation, setFilterLocation] = useState('all');
  const [filterRisk, setFilterRisk] = useState('all');
  const [filterDate, setFilterDate] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const enabledLocations = useMemo(() => locations.filter((l) => l.enabled), [locations]);

  const latestEscalations = useMemo(
    () =>
      history
        .filter((e) => e.direction === 'escalation' || e.direction === 'reminder')
        .slice(0, 3),
    [history]
  );

  const latestDeescalations = useMemo(
    () =>
      history
        .filter((e) => e.direction === 'de-escalation' || e.direction === 'recovery')
        .slice(0, 3),
    [history]
  );

  const simEscalations = useMemo(
    () => simEvents.filter((e) => e.direction === 'escalation' || e.direction === 'reminder'),
    [simEvents]
  );

  const simDeescalations = useMemo(
    () => simEvents.filter((e) => e.direction === 'de-escalation' || e.direction === 'recovery'),
    [simEvents]
  );

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((evt) => {
      if (filterLocation !== 'all' && evt.locationId !== filterLocation) return false;
      if (filterRisk !== 'all' && evt.currentRisk !== filterRisk) return false;
      if (filterStatus !== 'all' && evt.deliveryStatus !== filterStatus) return false;
      if (filterDate && !evt.timestamp.startsWith(filterDate)) return false;
      if (q) {
        const hay = `${evt.locationName} ${evt.previousRisk} ${evt.currentRisk} ${evt.safetyInstructions || ''} ${evt.deliveryStatus}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [history, searchQuery, filterLocation, filterRisk, filterStatus, filterDate]);

  const handleManualSweep = async () => {
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    setIsSweeping(true);
    setActionFeedback(null);
    try {
      const res = await runMonitoringSweepNow();
      for (const st of res.states) {
        const matchedEvt = res.eventsTriggered.find((e) => e.locationId === st.locationId) || null;
        if (matchedEvt) {
          await commitAlertTransitionTransaction(st, matchedEvt).catch((err) =>
            console.warn('Firestore transaction sync notice:', err)
          );
        }
      }
      await onRefresh();
      setActionFeedback({
        type: 'success',
        message: `Evaluated ${res.evaluatedCount} enabled locations; triggered ${res.eventsTriggered.length} alert transitions.`,
      });
    } catch (err: any) {
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Unable to run monitoring sweep.',
      });
    } finally {
      setIsSweeping(false);
    }
  };

  const handleRetryFailed = async () => {
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    setIsRetryingFailed(true);
    setActionFeedback(null);
    try {
      const res = await retryFailedNotifications();
      await onRefresh();
      setActionFeedback({
        type: 'success',
        message: `Retried ${res.retried} failed deliveries; recovered ${res.recovered}.`,
      });
    } catch (err: any) {
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Failed to retry failed SMS deliveries.',
      });
    } finally {
      setIsRetryingFailed(false);
    }
  };

  const handleGenerateAiBrief = async () => {
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    setIsLoadingAi(true);
    setActionFeedback(null);
    try {
      const brief = await fetchAiSituationBrief(aiBriefLocationId);
      setAiBrief(brief);
    } catch (err: any) {
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Unable to fetch AI situation brief.',
      });
    } finally {
      setIsLoadingAi(false);
    }
  };

  const runSimulationStep = async (stepIndex: number) => {
    const step = SIMULATION_SEQUENCE[stepIndex];
    if (!step) return;
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }

    setSimActive(true);
    setShowSimulationDrawer(true);
    setSimRunning(true);
    setActionFeedback(null);

    try {
      const outcome = await simulateHeatStep({
        locationId: simLocationId,
        airTemp: step.airTemp,
        humidity: step.humidity,
        forcePreviousRisk: step.stepIndex === 0 ? 'low' : simCurrentRisk,
        simulateSmsFailure: simFailSms,
        simulatePushFailure: simFailPush,
        forceChannels: { push: simPushEnabled, sms: simSmsEnabled },
      });

      setSimStepIdx(stepIndex);
      setSimCurrentRisk(outcome.state.currentRisk);
      if (outcome.event) {
        setSimLatestEvent(outcome.event);
        setSimEvents((prev) => [outcome.event!, ...prev]);
      }
    } catch (err: any) {
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Simulation step failed.',
      });
    } finally {
      setSimRunning(false);
    }
  };

  const handleSimulateTrajectory = async () => {
    if (!isAdmin) {
      await onSignInAdmin();
      return;
    }
    setSimActive(true);
    setShowSimulationDrawer(true);
    setSimAutoPlaying(true);
    setSimEvents([]);
    setSimLatestEvent(null);
    let rollingPrev: RiskLevel = 'low';

    try {
      for (let i = 1; i < SIMULATION_SEQUENCE.length; i++) {
        const step = SIMULATION_SEQUENCE[i];
        setSimStepIdx(i);
        const outcome = await simulateHeatStep({
          locationId: simLocationId,
          airTemp: step.airTemp,
          humidity: step.humidity,
          forcePreviousRisk: rollingPrev,
          simulateSmsFailure: simFailSms,
          simulatePushFailure: simFailPush,
          forceChannels: { push: simPushEnabled, sms: simSmsEnabled },
        });
        rollingPrev = outcome.state.currentRisk;
        setSimCurrentRisk(rollingPrev);
        if (outcome.event) {
          setSimLatestEvent(outcome.event);
          setSimEvents((prev) => [outcome.event!, ...prev]);
        }
        await new Promise((r) => setTimeout(r, 420));
      }
    } catch (err: any) {
      setActionFeedback({
        type: 'error',
        message: err?.message || 'Simulation sequence aborted.',
      });
    } finally {
      setSimAutoPlaying(false);
    }
  };

  const handleResetSimulation = () => {
    setSimActive(false);
    setSimAutoPlaying(false);
    setSimStepIdx(0);
    setSimCurrentRisk('low');
    setSimEvents([]);
    setSimLatestEvent(null);
  };

  return (
    <div className="space-y-6">
      {/* 1. Autonomous Monitor Header + 4 Clean KPI Cards */}
      <Card className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
              <span className="inline-flex items-center gap-1.5 uppercase tracking-wider text-[var(--hg-link)]">
                <BellRing className="w-4 h-4" aria-hidden="true" />
                {lang === 'ta' ? 'தானியங்கி வெப்ப எச்சரிக்கை மையம்' : 'Alert Escalation Center'}
              </span>
              <span className="text-[var(--hg-border-strong)]">&middot;</span>
              <span className="inline-flex items-center gap-1.5 text-[#15803D] dark:text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-[#15803D] dark:bg-emerald-400 animate-pulse" />
                {stats.schedulerStatus.intervalMinutes}m Backend Monitor Active
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-[var(--hg-text)]">
              {lang === 'ta'
                ? 'நிகழ்நேர வெப்ப அபாய கண்காணிப்பு & தானியங்கி அறிவிப்பு'
                : 'Autonomous Risk Detection, Escalation & Delivery Tracking'}
            </h3>
            <p className="text-xs text-[var(--hg-text-muted)] tabular-nums">
              Last check: {formatTime12(stats.schedulerStatus.lastRunAt)} &middot; Next:{' '}
              {formatTime12(stats.schedulerStatus.nextRunAt)} &middot; Gateway:{' '}
              {diagnostics.sms.smsReady ? 'Custom SMS Gateway Live' : 'Direct Phone Fallback'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <span className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-[10px] bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Admin: {firebaseUser?.email}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onSignInAdmin}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-xs font-extrabold transition cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign in as Admin ({BOOTSTRAPPED_ADMIN_EMAIL.split('@')[0]})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleManualSweep}
              disabled={isSweeping}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-[10px] bg-[#D95D39] hover:bg-[#B84726] text-white text-xs font-extrabold transition cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSweeping ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isSweeping ? 'Evaluating...' : 'Run Sweep Now'}</span>
            </button>
          </div>
        </div>

        {actionFeedback && (
          <div
            role="status"
            className={`rounded-[10px] px-4 py-3 text-xs sm:text-sm font-semibold border flex items-center justify-between gap-2 ${
              actionFeedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
            }`}
          >
            <span>{actionFeedback.message}</span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              className="underline text-xs cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Calm 4-Card KPI Strip (replaces cramped 8-tile wall) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[var(--hg-border)] tabular-nums">
          <div className="rounded-[12px] p-3.5 bg-[var(--hg-surface-muted)] border border-[var(--hg-border)]">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block">
              Active Alerts
            </span>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold text-[var(--hg-text)]">
                {stats.totalActiveAlerts}
              </span>
              <span className="text-xs text-[var(--hg-text-muted)]">
                of {enabledLocations.length} regions
              </span>
            </div>
          </div>

          <div className="rounded-[12px] p-3.5 bg-[var(--hg-surface-muted)] border border-[var(--hg-border)]">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block">
              Risk Tier Breakdown
            </span>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-extrabold">
              <span className="px-2 py-0.5 rounded-full bg-[#15803D] text-white">
                {stats.riskCounts.low} Low
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#B45309] text-white">
                {stats.riskCounts.moderate} Mod
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#C2410C] text-white">
                {stats.riskCounts.high} High
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#B91C1C] text-white">
                {stats.riskCounts.extreme} Ext
              </span>
            </div>
          </div>

          <div className="rounded-[12px] p-3.5 bg-[var(--hg-surface-muted)] border border-[var(--hg-border)]">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block">
              SMS / Push Delivered
            </span>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold text-[var(--hg-text)]">
                {stats.smsStats.sent}
                <span className="text-sm font-semibold text-[var(--hg-text-muted)]">
                  {' '}
                  / {stats.pushStats.sent}
                </span>
              </span>
              <span className="text-xs text-[var(--hg-text-muted)]">
                {stats.pushStats.registeredTokens} devices
              </span>
            </div>
          </div>

          <div className="rounded-[12px] p-3.5 bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex flex-col justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#B91C1C] dark:text-red-400 block">
              Failed Deliveries
            </span>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold text-[var(--hg-text)]">
                {stats.failedNotificationsCount}
              </span>
              {stats.failedNotificationsCount > 0 ? (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  disabled={isRetryingFailed}
                  className="text-xs font-extrabold text-[var(--hg-link)] hover:underline cursor-pointer"
                >
                  {isRetryingFailed ? 'Retrying...' : 'Retry now'}
                </button>
              ) : (
                <span className="text-xs font-semibold text-[#15803D] dark:text-emerald-400">
                  All clear
                </span>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* 2. Live Monitored Regions Grid + AI Trend Brief */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h4 className="text-base sm:text-lg font-extrabold text-[var(--hg-text)]">
              Live Regional Risk States ({enabledLocations.length} Enabled)
            </h4>
            <p className="text-xs text-[var(--hg-text-muted)] mt-0.5 tabular-nums">
              Thresholds: &lt;{settings.moderateThreshold}°C Low &middot; {settings.moderateThreshold}–
              {settings.highThreshold}°C Mod &middot; {settings.highThreshold}–
              {settings.extremeThreshold}°C High &middot; &gt;{settings.extremeThreshold}°C Extreme
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Select region for AI trend brief"
              value={aiBriefLocationId}
              onChange={(e) => setAiBriefLocationId(e.target.value)}
              className="min-h-[44px] px-3 rounded-[10px] bg-[var(--hg-surface)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)]"
            >
              {enabledLocations.map((l) => (
                <option key={l.locationId} value={l.locationId}>
                  {l.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleGenerateAiBrief}
              disabled={isLoadingAi}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-xs font-extrabold transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#F7A57B]" aria-hidden="true" />
              <span>{isLoadingAi ? 'Analyzing...' : 'AI Trend Brief'}</span>
            </button>
          </div>
        </div>

        {aiBrief && (
          <div className="bg-[#0B3B3C] text-white border border-white/15 rounded-[14px] p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#F7A57B] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                HeatGuard AI Risk Brief {aiBrief.aiAvailable ? '(Gemini Live)' : '(Protocol Fallback)'}
              </span>
              <button
                type="button"
                onClick={() => setAiBrief(null)}
                className="text-xs font-bold text-teal-100 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-sm text-teal-50/95 leading-relaxed">{aiBrief.riskRationale}</p>
            <p className="text-xs font-bold text-[#F7A57B]">{aiBrief.safetyInstructions}</p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {enabledLocations.map((loc) => {
            const st = states.find((s) => s.locationId === loc.locationId);
            const risk: RiskLevel = st?.currentRisk || 'low';
            return (
              <Card key={loc.locationId} padding="sm" className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h5 className="text-sm font-extrabold text-[var(--hg-text)] truncate">
                      {loc.name}
                    </h5>
                    <span className="text-xs text-[var(--hg-text-muted)] block truncate">
                      {loc.region || 'Tamil Nadu'} &middot; {loc.lat.toFixed(2)}, {loc.lng.toFixed(2)}
                    </span>
                  </div>
                  <RiskBadge risk={risk} lang={lang} compact />
                </div>

                {st ? (
                  <>
                    <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-[var(--hg-border)] text-xs tabular-nums">
                      <div>
                        <span className="text-[11px] text-[var(--hg-text-muted)] block">Feels Like</span>
                        <span className="text-base font-extrabold text-[var(--hg-text)]">
                          {st.currentHeatIndex.toFixed(1)}°C
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--hg-text-muted)] block">Air / RH</span>
                        <span className="font-extrabold text-[var(--hg-text)]">
                          {st.currentTemp}° / {st.currentHumidity}%
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--hg-text-muted)] block">3h Trend</span>
                        <span className="inline-flex items-center gap-1 font-extrabold text-[var(--hg-text)] capitalize">
                          {st.trend === 'rising' ? (
                            <TrendingUp className="w-3.5 h-3.5 text-[#B91C1C]" />
                          ) : st.trend === 'falling' ? (
                            <TrendingDown className="w-3.5 h-3.5 text-[#15803D]" />
                          ) : (
                            <Minus className="w-3.5 h-3.5 text-[var(--hg-text-muted)]" />
                          )}
                          {st.trend}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--hg-text-muted)] tabular-nums">
                      <span>Prev: {st.previousRisk.toUpperCase()}</span>
                      <span>Checked {formatTime12(st.lastEvaluatedAt)}</span>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[var(--hg-text-muted)]">
                    Waiting for first monitoring cycle...
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3. Progressive Disclosure Drawers: Live Alert Demo & 7-Step Simulation */}
      <div className="grid grid-cols-1 gap-4">
        {/* Drawer A: Quick Live Phone Alert Demo */}
        <Card as="section" className="space-y-4">
          <button
            type="button"
            onClick={() => setShowLiveDemoDrawer((v) => !v)}
            aria-expanded={showLiveDemoDrawer}
            className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-[10px] bg-[var(--hg-surface-muted)] text-[#15803D] dark:text-emerald-400 flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="text-sm sm:text-base font-extrabold text-[var(--hg-text)] block">
                  Quick Live Alert Demo (SMS Gateway &amp; Direct Phone Fallback)
                </span>
                <span className="text-xs text-[var(--hg-text-muted)] block truncate">
                  {diagnostics.sms.smsReady
                    ? 'SMS Gateway Live — dispatch a single opted-in test alert'
                    : 'Direct Phone Fallback Mode — send 1-tap WhatsApp or Phone SMS alert'}
                </span>
              </div>
            </div>
            <ChevronDown
              className={`w-5 h-5 text-[var(--hg-text-muted)] shrink-0 transition-transform duration-200 ${
                showLiveDemoDrawer ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {showLiveDemoDrawer && (
            <div className="pt-4 border-t border-[var(--hg-border)] space-y-4">
              {!diagnostics.sms.smsReady && (
                <div className="p-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs text-[var(--hg-text-secondary)] space-y-1">
                  <p className="font-bold text-[var(--hg-text)]">
                    Direct phone fallback is active (no server SMS gateway configured yet).
                  </p>
                  <p>
                    Use the <strong>WhatsApp</strong> or <strong>Phone SMS</strong> buttons below right now, or add{' '}
                    <code>SMS_API_URL</code> and <code>SMS_API_KEY</code> to your server <code>.env</code>.
                  </p>
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setDemoSmsError(null);
                  setDemoSmsResult(null);
                  if (!isAdmin) {
                    setDemoSmsError('Sign in with the admin account above to send a live demo alert.');
                    return;
                  }
                  if (!demoConsent) {
                    setDemoSmsError('Please confirm this is an opted-in recipient phone.');
                    return;
                  }
                  setIsSendingDemoSms(true);
                  try {
                    const res = await sendLiveDemoSms({
                      phone: demoPhone,
                      locationId: demoLocationId,
                      riskLevel: demoRiskLevel,
                      consentConfirmed: true,
                    });
                    setDemoSmsResult(res);
                    await onRefresh();
                  } catch (err: any) {
                    setDemoSmsError(err?.message || 'Failed to send live demo alert.');
                  } finally {
                    setIsSendingDemoSms(false);
                  }
                }}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
              >
                <div className="md:col-span-3 space-y-1.5">
                  <label htmlFor="demo-sms-phone" className="text-xs font-bold text-[var(--hg-text-secondary)] block">
                    Recipient Phone
                  </label>
                  <input
                    id="demo-sms-phone"
                    type="tel"
                    required
                    value={demoPhone}
                    onChange={(e) => setDemoPhone(e.target.value)}
                    placeholder="+9198400xxxxx"
                    className="w-full min-h-[46px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-mono font-bold text-[var(--hg-text)]"
                  />
                </div>

                <div className="md:col-span-3 space-y-1.5">
                  <label htmlFor="demo-sms-loc" className="text-xs font-bold text-[var(--hg-text-secondary)] block">
                    Alert Region
                  </label>
                  <select
                    id="demo-sms-loc"
                    value={demoLocationId}
                    onChange={(e) => setDemoLocationId(e.target.value)}
                    className="w-full min-h-[46px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-bold text-[var(--hg-text)]"
                  >
                    {locations.map((l) => (
                      <option key={`demo-${l.locationId}`} value={l.locationId}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <label htmlFor="demo-sms-risk" className="text-xs font-bold text-[var(--hg-text-secondary)] block">
                    Severity
                  </label>
                  <select
                    id="demo-sms-risk"
                    value={demoRiskLevel}
                    onChange={(e) => setDemoRiskLevel(e.target.value as 'high' | 'extreme')}
                    className="w-full min-h-[46px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-bold text-[var(--hg-text)]"
                  >
                    <option value="extreme">EXTREME (&gt;41°C)</option>
                    <option value="high">HIGH (36–41°C)</option>
                  </select>
                </div>

                <div className="md:col-span-4 flex flex-wrap sm:flex-nowrap gap-2">
                  <button
                    type="submit"
                    disabled={isSendingDemoSms || !demoPhone.trim()}
                    className="flex-1 min-h-[46px] px-3 rounded-[10px] bg-[#15803D] hover:bg-[#166534] text-white text-xs font-extrabold transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {isSendingDemoSms ? 'Sending...' : 'Send Gateway SMS'}
                  </button>

                  {(() => {
                    const rawDigits = demoPhone.replace(/\D/g, '');
                    const normalizedDigits =
                      rawDigits.length === 10 && /^[6-9]/.test(rawDigits)
                        ? `91${rawDigits}`
                        : rawDigits;
                    const locName =
                      locations.find((l) => l.locationId === demoLocationId)?.name || 'Chennai';
                    const alertText =
                      demoRiskLevel === 'extreme'
                        ? `[Chennai Heat Guard] EXTREME HEAT ALERT (${locName}): Feels like 43.2C. Pause heavy outdoor work 12 PM - 4 PM, move to shade, drink ORS/water every 20 min.`
                        : `[Chennai Heat Guard] HIGH HEAT WARNING (${locName}): Feels like 38.4C. Take 15 min shade breaks hourly and hydrate regularly.`;
                    const hasValidPhone = normalizedDigits.length >= 10;
                    const waHref = hasValidPhone
                      ? `https://wa.me/${normalizedDigits}?text=${encodeURIComponent(alertText)}`
                      : undefined;
                    const smsHref = hasValidPhone
                      ? `sms:+${normalizedDigits}?body=${encodeURIComponent(alertText)}`
                      : undefined;

                    return (
                      <>
                        <a
                          href={waHref || '#'}
                          target={waHref ? '_blank' : undefined}
                          rel={waHref ? 'noopener noreferrer' : undefined}
                          onClick={(e) => {
                            if (!waHref) e.preventDefault();
                          }}
                          className={`min-h-[46px] px-3 rounded-[10px] border text-xs font-bold inline-flex items-center justify-center whitespace-nowrap transition ${
                            waHref
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800'
                              : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-muted)] border-[var(--hg-border)] pointer-events-none'
                          }`}
                        >
                          WhatsApp
                        </a>
                        <a
                          href={smsHref || '#'}
                          onClick={(e) => {
                            if (!smsHref) e.preventDefault();
                          }}
                          className={`min-h-[46px] px-3 rounded-[10px] border text-xs font-bold inline-flex items-center justify-center whitespace-nowrap transition ${
                            smsHref
                              ? 'bg-sky-50 hover:bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800'
                              : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-muted)] border-[var(--hg-border)] pointer-events-none'
                          }`}
                        >
                          Phone SMS
                        </a>
                      </>
                    );
                  })()}
                </div>

                <div className="md:col-span-12">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--hg-text-secondary)] cursor-pointer min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={demoConsent}
                      onChange={(e) => setDemoConsent(e.target.checked)}
                      className="h-4 w-4 accent-[var(--hg-action-bg)]"
                    />
                    <span>I confirm this is my own or explicitly opted-in mobile number for a single live demo alert.</span>
                  </label>
                </div>
              </form>

              {demoSmsError && (
                <div className="p-3 rounded-[10px] bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs font-semibold text-red-900 dark:text-red-200">
                  {demoSmsError}
                </div>
              )}

              {demoSmsResult && (
                <div className="p-3.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs space-y-1.5">
                  <div className="font-extrabold text-[var(--hg-text)]">
                    {demoSmsResult.sentViaCarrier
                      ? `Live SMS Dispatched to ${demoSmsResult.maskedPhone}`
                      : `Fallback Mode (${demoSmsResult.status}) — ${demoSmsResult.maskedPhone}`}
                  </div>
                  <p className="text-[var(--hg-text-secondary)]">{demoSmsResult.responseText}</p>
                  <div className="p-2.5 rounded-[8px] bg-[var(--hg-surface)] border border-[var(--hg-border)] font-mono text-[11px] text-[var(--hg-text)]">
                    {demoSmsResult.messagePreview}
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Drawer B: Manual Heat Escalation Simulation */}
        <Card as="section" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowSimulationDrawer((v) => !v)}
              aria-expanded={showSimulationDrawer}
              className="flex-1 min-h-[44px] flex items-center gap-3 text-left cursor-pointer"
            >
              <div className="h-9 w-9 rounded-[10px] bg-[var(--hg-surface-muted)] text-[var(--hg-link)] flex items-center justify-center shrink-0">
                <Play className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm sm:text-base font-extrabold text-[var(--hg-text)]">
                    Manual Heat Escalation Simulation (Zero Real SMS)
                  </span>
                  {simActive && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] text-[11px] font-extrabold">
                      Active
                    </span>
                  )}
                </div>
                <span className="text-xs text-[var(--hg-text-muted)] block truncate">
                  Test LOW → MODERATE → HIGH → EXTREME → RECOVERY transitions safely without contacting recipients
                </span>
              </div>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSimulateTrajectory}
                disabled={simAutoPlaying || simRunning}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{simAutoPlaying ? 'Simulating...' : 'Run 7-Step Demo'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSimulationDrawer((v) => !v)}
                aria-label="Toggle simulation controls"
                className="min-h-[44px] min-w-[44px] rounded-[10px] bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] flex items-center justify-center cursor-pointer"
              >
                <ChevronDown
                  className={`w-5 h-5 text-[var(--hg-text-muted)] transition-transform duration-200 ${
                    showSimulationDrawer ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          {showSimulationDrawer && (
            <div className="pt-4 border-t border-[var(--hg-border)] space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-4 space-y-2.5">
                  <label className="text-xs font-bold text-[var(--hg-text-secondary)] block">
                    Target Region
                  </label>
                  <select
                    value={simLocationId}
                    onChange={(e) => setSimLocationId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)]"
                  >
                    {locations.map((l) => (
                      <option key={l.locationId} value={l.locationId}>
                        {l.name} {!l.enabled ? '(Disabled)' : ''}
                      </option>
                    ))}
                  </select>

                  <div className="flex flex-wrap gap-3 text-xs pt-1">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--hg-text-secondary)]">
                      <input type="checkbox" checked={simPushEnabled} onChange={(e) => setSimPushEnabled(e.target.checked)} className="accent-[var(--hg-action-bg)]" />
                      <span>Push</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--hg-text-secondary)]">
                      <input type="checkbox" checked={simSmsEnabled} onChange={(e) => setSimSmsEnabled(e.target.checked)} className="accent-[var(--hg-action-bg)]" />
                      <span>SMS</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#B91C1C] dark:text-red-400">
                      <input type="checkbox" checked={simFailSms} onChange={(e) => setSimFailSms(e.target.checked)} className="accent-[#B91C1C]" />
                      <span>Fail SMS</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#B91C1C] dark:text-red-400">
                      <input type="checkbox" checked={simFailPush} onChange={(e) => setSimFailPush(e.target.checked)} className="accent-[#B91C1C]" />
                      <span>Fail Push</span>
                    </label>
                  </div>
                </div>

                <div className="lg:col-span-8 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--hg-text-secondary)]">
                      Step-by-Step Trigger (Current: <strong className="uppercase text-[var(--hg-text)]">{simCurrentRisk}</strong>)
                    </span>
                    <button
                      type="button"
                      onClick={handleResetSimulation}
                      disabled={!simActive && simEvents.length === 0}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)] cursor-pointer disabled:opacity-40"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Reset
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {SIMULATION_SEQUENCE.map((step) => {
                      const isSelected = simActive && simStepIdx === step.stepIndex;
                      return (
                        <button
                          key={step.stepIndex}
                          type="button"
                          disabled={simRunning || simAutoPlaying}
                          onClick={() => runSimulationStep(step.stepIndex)}
                          className={`min-h-[40px] px-3 rounded-[10px] text-xs font-bold border transition cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] border-[var(--hg-action-bg)]'
                              : 'bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] border-[var(--hg-border)] text-[var(--hg-text)]'
                          }`}
                        >
                          {step.label} (~{step.expectedHi}°C)
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {simActive && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-3 border-t border-[var(--hg-border)]">
                  <div className="rounded-[12px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] p-3.5 space-y-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-link)] block">
                      Notification Preview
                    </span>
                    {simLatestEvent ? (
                      <div className="space-y-2 text-xs">
                        <div className="p-2.5 rounded-[10px] bg-[var(--hg-surface)] border border-[var(--hg-border)] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-[var(--hg-text)]">Push</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${statusChipClasses(simLatestEvent.pushStatus)}`}>
                              {simLatestEvent.pushStatus}
                            </span>
                          </div>
                          <p className="font-bold text-[var(--hg-text)]">{simLatestEvent.pushPreview?.title}</p>
                          <p className="text-[var(--hg-text-secondary)]">{simLatestEvent.pushPreview?.body}</p>
                        </div>
                        <div className="p-2.5 rounded-[10px] bg-[var(--hg-surface)] border border-[var(--hg-border)] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-[var(--hg-text)]">
                              SMS ({simLatestEvent.smsPreview?.recipientPhonesMasked?.length || 0} targeted)
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${statusChipClasses(simLatestEvent.smsStatus)}`}>
                              {simLatestEvent.smsStatus}
                            </span>
                          </div>
                          <p className="font-mono text-[11px] text-[var(--hg-text-secondary)]">
                            {simLatestEvent.smsPreview?.message}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--hg-text-muted)]">Select a step above to preview payloads.</p>
                    )}
                  </div>

                  <div className="rounded-[12px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] p-3.5 space-y-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#C2410C] dark:text-orange-400 flex items-center gap-1">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Simulated Escalations ({simEscalations.length})
                    </span>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {simEscalations.length === 0 ? (
                        <p className="text-xs text-[var(--hg-text-muted)]">None yet.</p>
                      ) : (
                        simEscalations.map((e) => (
                          <div key={e.id} className="p-2.5 rounded-[10px] bg-[var(--hg-surface)] border border-[var(--hg-border)] text-xs space-y-0.5">
                            <div className="flex items-center justify-between font-extrabold text-[var(--hg-text)]">
                              <span>{e.previousRisk.toUpperCase()} &rarr; {e.currentRisk.toUpperCase()}</span>
                              <span className="tabular-nums text-[var(--hg-text-muted)]">{e.heatIndex.toFixed(1)}°C</span>
                            </div>
                            <p className="text-[var(--hg-text-secondary)] line-clamp-2">{e.safetyInstructions}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-[12px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] p-3.5 space-y-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#15803D] dark:text-emerald-400 flex items-center gap-1">
                      <ArrowDownRight className="w-3.5 h-3.5" />
                      Simulated Recoveries ({simDeescalations.length})
                    </span>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {simDeescalations.length === 0 ? (
                        <p className="text-xs text-[var(--hg-text-muted)]">None yet.</p>
                      ) : (
                        simDeescalations.map((e) => (
                          <div key={e.id} className="p-2.5 rounded-[10px] bg-[var(--hg-surface)] border border-[var(--hg-border)] text-xs space-y-0.5">
                            <div className="flex items-center justify-between font-extrabold text-[var(--hg-text)]">
                              <span>{e.previousRisk.toUpperCase()} &rarr; {e.currentRisk.toUpperCase()}</span>
                              <span className="tabular-nums text-[var(--hg-text-muted)]">{e.heatIndex.toFixed(1)}°C</span>
                            </div>
                            <p className="text-[var(--hg-text-secondary)] line-clamp-2">{e.safetyInstructions}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* 4. Recent Escalation & Recovery Highlights (shown when events exist) */}
      {(latestEscalations.length > 0 || latestDeescalations.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="space-y-3">
            <h4 className="text-sm font-extrabold text-[var(--hg-text)] flex items-center gap-1.5">
              <ArrowUpRight className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
              Latest Escalations ({latestEscalations.length})
            </h4>
            {latestEscalations.length === 0 ? (
              <p className="text-xs text-[var(--hg-text-muted)]">No automatic escalations triggered yet.</p>
            ) : (
              <div className="space-y-2">
                {latestEscalations.map((evt) => (
                  <div key={evt.id} className="p-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[var(--hg-text)]">{evt.locationName}</span>
                      <RiskBadge risk={evt.currentRisk} lang={lang} compact />
                    </div>
                    <p className="text-[var(--hg-text-secondary)]">{evt.safetyInstructions}</p>
                    <div className="flex items-center justify-between text-[11px] text-[var(--hg-text-muted)] tabular-nums">
                      <span>HI {evt.heatIndex.toFixed(1)}°C &middot; {evt.recipientCount} recipients</span>
                      <span>{formatDateTime12(evt.timestamp)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <h4 className="text-sm font-extrabold text-[var(--hg-text)] flex items-center gap-1.5">
              <ArrowDownRight className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
              Latest De-Escalations ({latestDeescalations.length})
            </h4>
            {latestDeescalations.length === 0 ? (
              <p className="text-xs text-[var(--hg-text-muted)]">No heat recovery transitions recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {latestDeescalations.map((evt) => (
                  <div key={evt.id} className="p-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[var(--hg-text)]">{evt.locationName}</span>
                      <RiskBadge risk={evt.currentRisk} lang={lang} compact />
                    </div>
                    <p className="text-[var(--hg-text-secondary)]">{evt.safetyInstructions}</p>
                    <div className="flex items-center justify-between text-[11px] text-[var(--hg-text-muted)] tabular-nums">
                      <span>HI {evt.heatIndex.toFixed(1)}°C &middot; {evt.recipientCount} notified</span>
                      <span>{formatDateTime12(evt.timestamp)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 5. Searchable Alert History Table */}
      <div className="hg-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--hg-border)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-base font-extrabold text-[var(--hg-text)]">
                Alert Escalation History Log
              </h4>
              <p className="text-xs text-[var(--hg-text-muted)]">
                Audit trail of risk transitions, recipient counts, and Push / SMS delivery status.
              </p>
            </div>
            <span className="text-xs font-bold text-[var(--hg-text-muted)] tabular-nums">
              Showing {filteredHistory.length} of {history.length} records
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--hg-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search alerts..."
                className="w-full min-h-[44px] pl-9 pr-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs text-[var(--hg-text)]"
              />
            </div>

            <select
              value={filterLocation}
              onChange={(e) => setFilterLocation(e.target.value)}
              className="min-h-[44px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)]"
            >
              <option value="all">All Locations</option>
              {locations.map((l) => (
                <option key={l.locationId} value={l.locationId}>
                  {l.name}
                </option>
              ))}
            </select>

            <select
              value={filterRisk}
              onChange={(e) => setFilterRisk(e.target.value)}
              className="min-h-[44px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)]"
            >
              <option value="all">All Risk Levels</option>
              <option value="low">LOW</option>
              <option value="moderate">MODERATE</option>
              <option value="high">HIGH</option>
              <option value="extreme">EXTREME</option>
            </select>

            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="min-h-[44px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs text-[var(--hg-text)]"
            />

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="min-h-[44px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)]"
            >
              <option value="all">All Statuses</option>
              <option value="sent">Sent</option>
              <option value="partial">Partial</option>
              <option value="failed">Failed</option>
              <option value="simulated">Simulated</option>
              <option value="skipped">Dashboard Only</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--hg-surface-muted)] border-b border-[var(--hg-border)] text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)]">
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Previous</th>
                <th className="py-3 px-4">Current</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4 text-right">Recipients</th>
                <th className="py-3 px-4">Push</th>
                <th className="py-3 px-4">SMS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hg-border)] text-xs">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[var(--hg-text-muted)]">
                    No alert transition records match your current filters.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((evt) => (
                  <tr
                    key={evt.id}
                    className="hover:bg-[var(--hg-surface-muted)]/60 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-extrabold text-[var(--hg-text)]">{evt.locationName}</div>
                      <div className="text-[11px] text-[var(--hg-text-muted)] tabular-nums">
                        HI {evt.heatIndex.toFixed(1)}°C &middot; {evt.direction}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <RiskBadge risk={evt.previousRisk} lang={lang} compact />
                    </td>
                    <td className="py-3 px-4">
                      <RiskBadge risk={evt.currentRisk} lang={lang} compact />
                    </td>
                    <td className="py-3 px-4 text-[var(--hg-text-secondary)] tabular-nums whitespace-nowrap">
                      {formatDateTime12(evt.timestamp)}
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold tabular-nums text-[var(--hg-text)]">
                      {evt.recipientCount}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${statusChipClasses(evt.pushStatus)}`}>
                        {evt.pushStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${statusChipClasses(evt.smsStatus)}`}>
                        {evt.smsStatus}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Compact Architecture Note */}
      <Card padding="sm" className="p-4 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-[var(--hg-link)] shrink-0" aria-hidden="true" />
            <h4 className="text-xs sm:text-sm font-extrabold text-[var(--hg-text)]">
              {settings.monitoringInterval}-Minute Backend Monitor &amp; Firebase Plan Note
            </h4>
          </div>
          <button
            type="button"
            onClick={() => setShowBlazeGuide((v) => !v)}
            className="text-xs font-extrabold text-[var(--hg-link)] hover:underline self-start sm:self-auto cursor-pointer"
          >
            {showBlazeGuide ? 'Hide details' : 'Spark vs Blaze details'}
          </button>
        </div>
        <p className="text-xs text-[var(--hg-text-muted)] leading-relaxed">
          HeatGuard runs its {settings.monitoringInterval}-minute monitor inside Node.js (
          <code>services/escalationEngine.ts</code>) without requiring an open browser or paid Firebase Blaze billing.
        </p>
        {showBlazeGuide && (
          <p className="pt-2 border-t border-[var(--hg-border)] text-xs text-[var(--hg-text-secondary)] leading-relaxed">
            Firebase Scheduled Cloud Functions v2 require the <strong>Blaze</strong> plan. This Express scheduler runs independently using <code>setInterval</code>, persists state in <code>.runtime/escalation-store.json</code>, and syncs atomic Firestore updates via <code>runTransaction</code>.
          </p>
        )}
      </Card>
    </div>
  );
};
