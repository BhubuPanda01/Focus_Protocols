import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarOff,
  Flame,
  Gift,
  Moon,
  Pause,
  Play,
  Square,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardSnapshot, NonStudyCategoryKey } from '../shared/types';
import {
  formatClockTimer,
  formatDecimalHours,
  formatHoursMinutesFromMinutes,
  formatHoursMinutesFromMs,
  formatLocalTime,
} from '../utils/format';

interface DashboardViewProps {
  snapshot: DashboardSnapshot;
  liveElapsedMs: number;
  onClockIn: (note: string) => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onClockOut: () => Promise<void>;
  onDismissRecovery: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onNavigate: (tab: 'dashboard' | 'timebank' | 'rewards' | 'history' | 'badges' | 'settings') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  snapshot,
  liveElapsedMs,
  onClockIn,
  onPause,
  onResume,
  onClockOut,
  onDismissRecovery,
  onRefresh,
  onNavigate,
}) => {
  const [noteInput, setNoteInput] = useState(snapshot.activeSession.note || '');
  const [busy, setBusy] = useState(false);
  const [handledGapFromMs, setHandledGapFromMs] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem('mission_last_handled_gap_from_ms');
      return saved ? Number(saved) : null;
    } catch {
      return null;
    }
  });
  const [showGapModal, setShowGapModal] = useState(false);
  const [gapFeedback, setGapFeedback] = useState<string | null>(null);

  // Holiday modal state
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const todayIso = new Date().toISOString().slice(0, 10);
  const [holStart, setHolStart] = useState(todayIso);
  const [holEnd, setHolEnd] = useState(todayIso);
  const [holReason, setHolReason] = useState('');
  const [holError, setHolError] = useState<string | null>(null);

  useEffect(() => {
    if (snapshot.activeSession.status !== 'IDLE') {
      setNoteInput(snapshot.activeSession.note || '');
    }
  }, [snapshot.activeSession.status, snapshot.activeSession.note]);

  const { activeSession, countdown, streak, timeBank } = snapshot;
  const isRunning = activeSession.status === 'RUNNING';
  const isPaused = activeSession.status === 'PAUSED';
  const isIdle = activeSession.status === 'IDLE';

  const handleAction = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const markGapHandled = (fromMs: number) => {
    setHandledGapFromMs(fromMs);
    try {
      localStorage.setItem('mission_last_handled_gap_from_ms', String(fromMs));
    } catch {
      // ignore
    }
  };

  const handleClockInClick = async () => {
    const gapToAsk =
      snapshot.recentGap && snapshot.recentGap.fromMs !== handledGapFromMs
        ? snapshot.recentGap
        : null;
    await handleAction(() => onClockIn(noteInput));
    if (gapToAsk) {
      setShowGapModal(true);
    }
  };

  const handleTagGap = async (categoryKey: NonStudyCategoryKey) => {
    if (!snapshot.recentGap) return;
    const cat = snapshot.timeBank.categories.find((c) => c.key === categoryKey);
    const prevActual = cat?.actualLoggedMinutes ?? 0;
    const nextActual = prevActual + snapshot.recentGap.gapMinutes;
    await window.missionAPI.logNonStudyUnused(
      categoryKey,
      nextActual,
      `Auto-tagged ${snapshot.recentGap.gapMinutes}m study gap`
    );
    markGapHandled(snapshot.recentGap.fromMs);
    setShowGapModal(false);
    setGapFeedback(
      `Logged ${formatHoursMinutesFromMinutes(snapshot.recentGap.gapMinutes)} to ${cat?.label || categoryKey}.`
    );
    await onRefresh();
  };

  const handleSkipGap = () => {
    if (snapshot.recentGap) {
      markGapHandled(snapshot.recentGap.fromMs);
    }
    setShowGapModal(false);
  };

  const handleApplyHolidayModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setHolError(null);
    try {
      await window.missionAPI.applyHolidayRange(
        holStart,
        holEnd,
        holReason || 'Planned Holiday / Leave'
      );
      setShowHolidayModal(false);
      setHolReason('');
      await onRefresh();
    } catch (err) {
      setHolError(err instanceof Error ? err.message : 'Failed to apply holiday.');
    }
  };

  const showGapBanner =
    snapshot.recentGap && snapshot.recentGap.fromMs !== handledGapFromMs && !showGapModal;

  return (
    <div className="space-y-6">
      {/* Sleep Wake-Up Prompt */}
      {snapshot.sleepState.isSleeping && snapshot.sleepState.sleepStartedAtMs && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#9D8DF1]/15 border border-[#9D8DF1]/35 rounded-xl px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-white">
            <Moon className="w-4 h-4 text-[#9D8DF1] shrink-0" />
            <span>
              You went to sleep at{' '}
              <span className="font-mono font-semibold">
                {formatLocalTime(snapshot.sleepState.sleepStartedAtMs)}
              </span>
              . Open Time Bank to log your sleep &amp; credit any unused hours.
            </span>
          </div>
          <button
            onClick={() => onNavigate('timebank')}
            className="px-3.5 py-1.5 rounded-lg bg-[#9D8DF1] text-[#0B0D12] font-semibold shrink-0"
          >
            Log Wake-Up in Time Bank
          </button>
        </div>
      )}

      {/* Smart Study-Gap Detector Banner */}
      {showGapBanner && snapshot.recentGap && (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#171B26] border border-[#2A3142] rounded-xl px-4 py-3 text-xs">
          <div className="text-[#E5E7EB]">
            Away for{' '}
            <span className="font-mono font-semibold text-[#9D8DF1]">
              {formatHoursMinutesFromMinutes(snapshot.recentGap.gapMinutes)}
            </span>{' '}
            ({formatLocalTime(snapshot.recentGap.fromMs)} –{' '}
            {formatLocalTime(snapshot.recentGap.toMs)}). Tag this break?
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['meals', 'Meals'],
                ['refreshment', 'Refreshment'],
                ['bathing', 'Bathing'],
                ['exercise', 'Exercise'],
                ['selfCare', 'Self-Care'],
              ] as Array<[NonStudyCategoryKey, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => handleTagGap(k)}
                className="px-2.5 py-1 rounded-lg bg-[#0B0D12] hover:bg-[#9D8DF1]/20 border border-[#2A3142] hover:border-[#9D8DF1]/40 text-white text-[11px] transition-colors"
              >
                {label}
              </button>
            ))}
            <button
              onClick={handleSkipGap}
              className="px-2 py-1 text-[#8A94A6] hover:text-white text-[11px]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {gapFeedback && (
        <div className="text-xs text-[#34D399] bg-[#34D399]/10 border border-[#34D399]/25 rounded-xl px-4 py-2">
          {gapFeedback}
        </div>
      )}

      {/* Crash / System Sleep Recovery Banner */}
      {activeSession.recoveryReason !== 'NONE' && (
        <div className="flex items-center justify-between gap-4 bg-[#FBBF24]/10 border border-[#FBBF24]/30 rounded-xl px-4 py-3 text-sm">
          <div className="flex items-center gap-3 text-[#FBBF24]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {activeSession.recoveryReason === 'SYSTEM_SLEEP'
                ? 'System sleep detected — your active study session was automatically paused so sleep time is not counted.'
                : 'Active study session recovered from previous run using persistent timestamps.'}
            </span>
          </div>
          <button
            onClick={onDismissRecovery}
            className="text-[#FBBF24] hover:text-white p-1 rounded-lg transition-colors"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TOP SECTION: Mission 23 May 2027 · Remaining Prep Hours · Overall Progress */}
      <section className="bg-[#11141C] border border-[#222836] rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2.5 text-xs font-medium text-[#9D8DF1] tracking-wide uppercase">
              <span className="inline-block w-2 h-2 rounded-full bg-[#9D8DF1]" />
              Mission 23 May 2027 · {snapshot.settings.examName}
            </div>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="text-3xl sm:text-4xl font-semibold font-mono tracking-tight text-white">
                {countdown.remainingHours.toLocaleString()}h{' '}
                {String(countdown.remainingMinutesPart).padStart(2, '0')}m
              </span>
              <span className="text-xs text-[#8A94A6]">
                remaining until 20 May 2027, 23:59:59
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 lg:text-right border-t lg:border-t-0 pt-4 lg:pt-0 border-[#1E2432]">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#8A94A6]">
                Available Study
              </div>
              <div className="text-lg font-semibold font-mono text-white mt-0.5">
                {countdown.plannedRemainingStudyHours.toLocaleString()}h
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#8A94A6]">
                Target Remaining
              </div>
              <div className="text-lg font-semibold font-mono text-white mt-0.5">
                {snapshot.totalStudyHoursRemaining.toFixed(1)}h
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#8A94A6]">
                Overall Progress
              </div>
              <div className="text-lg font-semibold font-mono text-[#9D8DF1] mt-0.5">
                {snapshot.overallProgressPercent.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CENTRAL SECTION: Clock-In/Out + Next Scratch Card Milestone */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Corporate-Style Clock-In / Clock-Out */}
        <section className="lg:col-span-7 bg-[#11141C] border border-[#222836] rounded-2xl p-6 flex flex-col justify-between space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-[#8A94A6]">Focus Attendance</h2>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={`inline-block w-2 h-2 rounded-full ${
                    isRunning
                      ? 'bg-[#34D399] animate-pulse'
                      : isPaused
                        ? 'bg-[#FBBF24]'
                        : 'bg-[#4B5563]'
                  }`}
                />
                <span className="text-xs font-medium text-white">
                  {isRunning
                    ? `Clocked In since ${activeSession.startedAtMs ? formatLocalTime(activeSession.startedAtMs) : ''}`
                    : isPaused
                      ? 'Session Paused'
                      : 'Ready to Clock In'}
                </span>
              </div>
            </div>

            {snapshot.unscratchedCardsCount > 0 && (
              <button
                onClick={() => onNavigate('rewards')}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#9D8DF1]/15 border border-[#9D8DF1]/40 text-[#9D8DF1] text-xs font-medium hover:bg-[#9D8DF1]/25 transition-colors"
              >
                <Gift className="w-3.5 h-3.5" />
                {snapshot.unscratchedCardsCount} Scratch Card Ready
              </button>
            )}
          </div>

          <div className="py-2">
            <div className="text-5xl sm:text-6xl font-mono font-semibold tracking-tight text-white">
              {formatClockTimer(liveElapsedMs)}
            </div>
            <div className="mt-4">
              <input
                type="text"
                placeholder="Optional focus subject (e.g., GS2 Polity — Constitutional Bodies)"
                value={noteInput}
                disabled={!isIdle}
                onChange={(e) => setNoteInput(e.target.value)}
                className="w-full bg-[#0B0D12] border border-[#222836] rounded-xl px-3.5 py-2 text-sm text-white placeholder-[#5A6478] focus:outline-none focus:border-[#9D8DF1] disabled:opacity-60"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isIdle ? (
              <button
                disabled={busy}
                onClick={handleClockInClick}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9D8DF1] hover:bg-[#8B7AE8] text-[#0B0D12] font-semibold text-sm transition-colors disabled:opacity-50"
              >
                <Play className="w-4 h-4 fill-current" />
                CLOCK IN — START STUDY
              </button>
            ) : (
              <>
                {isRunning ? (
                  <button
                    disabled={busy}
                    onClick={() => handleAction(onPause)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#171B26] hover:bg-[#1E2432] border border-[#2A3142] text-white font-medium text-sm transition-colors disabled:opacity-50"
                  >
                    <Pause className="w-4 h-4" />
                    Pause Break
                  </button>
                ) : (
                  <button
                    disabled={busy}
                    onClick={() => handleAction(onResume)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#34D399]/15 hover:bg-[#34D399]/25 border border-[#34D399]/40 text-[#34D399] font-medium text-sm transition-colors disabled:opacity-50"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Resume Study
                  </button>
                )}

                <button
                  disabled={busy}
                  onClick={() => handleAction(onClockOut)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F87171]/15 hover:bg-[#F87171]/25 border border-[#F87171]/40 text-[#F87171] font-semibold text-sm transition-colors disabled:opacity-50"
                >
                  <Square className="w-4 h-4 fill-current" />
                  CLOCK OUT — STOP STUDY
                </button>
              </>
            )}
          </div>
        </section>

        {/* Reward Milestone & Cumulative Progress */}
        <section className="lg:col-span-5 bg-[#11141C] border border-[#222836] rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs uppercase tracking-wider text-[#8A94A6]">
                Total Accumulated Study
              </div>
              <div className="text-3xl font-semibold font-mono text-white mt-1">
                {formatDecimalHours(snapshot.totalFocusedMs)}h
              </div>
              <div className="text-xs text-[#8A94A6] mt-0.5">
                {formatHoursMinutesFromMs(snapshot.totalFocusedMs)} total focused
              </div>
            </div>

            <div className="text-right">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#171B26] border border-[#222836] text-xs font-medium text-white">
                <Flame className="w-3.5 h-3.5 text-[#FBBF24]" />
                {streak.currentStreak}d Streak
              </div>
            </div>
          </div>

          <div className="bg-[#171B26] border border-[#222836] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#8A94A6] font-medium">
                NEXT SCRATCH CARD (#{snapshot.nextMilestoneNumber})
              </span>
              <span className="font-mono text-[#9D8DF1] font-semibold">
                {snapshot.milestoneProgressPercent.toFixed(0)}%
              </span>
            </div>

            <div className="text-sm font-mono text-white">
              {snapshot.currentCycleHours.toFixed(1)} / {snapshot.milestoneHoursTarget} HOURS
            </div>

            <div className="h-2 w-full bg-[#0B0D12] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#9D8DF1] rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, snapshot.milestoneProgressPercent)}%` }}
              />
            </div>

            <div className="text-xs text-[#8A94A6]">
              <span className="font-mono text-white">
                {snapshot.hoursRemainingToNextReward.toFixed(1)} hours
              </span>{' '}
              remaining to unlock next reward
            </div>
          </div>
        </section>
      </div>

      {/* LOWER SECTION: Today's Focus · Time Bank · Recent Achievements & Latest Reward */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5 space-y-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs uppercase tracking-wider text-[#8A94A6]">
                Today&apos;s Focus
              </div>
              <button
                onClick={() => setShowHolidayModal(true)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#171B26] hover:bg-[#222836] border border-[#2A3142] text-[11px] text-[#34D399] font-medium transition-colors"
              >
                <CalendarOff className="w-3 h-3" />
                Apply Holiday
              </button>
            </div>
            <div className="text-2xl font-semibold font-mono text-white mt-2">
              {formatHoursMinutesFromMs(snapshot.todayFocusedMs)}
            </div>
          </div>
          <div className="text-xs text-[#8A94A6]">
            {streak.todayIsHoliday ? (
              <span className="inline-flex items-center gap-1 text-[#34D399]">
                <CalendarOff className="w-3.5 h-3.5" />
                Planned Holiday · Streak Protected
              </span>
            ) : streak.todayQualifies ? (
              <span className="text-[#34D399]">
                Qualifying day complete ({streak.dailyThresholdMinutes}m+ threshold met)
              </span>
            ) : (
              <span>
                {Math.max(
                  0,
                  streak.dailyThresholdMinutes - Math.floor(snapshot.todayFocusedMs / 60000)
                )}
                m to qualify today&apos;s streak
              </span>
            )}
          </div>
        </div>

        <button
          onClick={() => onNavigate('timebank')}
          className="text-left bg-[#11141C] hover:border-[#2E364A] border border-[#222836] rounded-2xl p-5 space-y-2 transition-colors"
        >
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-[#8A94A6]">
            <span>Flexible Time Bank</span>
            <Wallet className="w-3.5 h-3.5 text-[#9D8DF1]" />
          </div>
          <div className="text-2xl font-semibold font-mono text-white">
            {Math.floor(timeBank.timeBankBalanceMinutes / 60)}h{' '}
            {String(timeBank.timeBankBalanceMinutes % 60).padStart(2, '0')}m
          </div>
          <div className="text-xs text-[#8A94A6]">
            Today&apos;s study budget:{' '}
            <span className="text-white font-mono">
              {Math.floor(timeBank.effectiveStudyAllocationMinutes / 60)}h{' '}
              {String(timeBank.effectiveStudyAllocationMinutes % 60).padStart(2, '0')}m
            </span>
          </div>
        </button>

        <button
          onClick={() =>
            onNavigate(snapshot.latestReward ? 'rewards' : 'badges')
          }
          className="text-left bg-[#11141C] hover:border-[#2E364A] border border-[#222836] rounded-2xl p-5 space-y-2 transition-colors"
        >
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-[#8A94A6]">
            <span>Latest Reward & Badges</span>
            <Award className="w-3.5 h-3.5 text-[#9D8DF1]" />
          </div>
          {snapshot.latestReward ? (
            <>
              <div className="text-sm font-semibold text-white truncate">
                {snapshot.latestReward.scratchedAtMs
                  ? snapshot.latestReward.rewardTitle
                  : `Sealed Scratch Card #${snapshot.latestReward.milestoneNumber}`}
              </div>
              <div className="text-xs text-[#8A94A6]">
                {snapshot.recentBadges.length > 0
                  ? `Latest badge: ${snapshot.recentBadges[0].name}`
                  : 'Complete 7 qualifying days for First Discipline Badge'}
              </div>
            </>
          ) : (
            <>
              <div className="text-sm font-semibold text-white">
                {snapshot.recentBadges.length > 0
                  ? snapshot.recentBadges[0].name
                  : 'No rewards unlocked yet'}
              </div>
              <div className="text-xs text-[#8A94A6]">
                Reach {snapshot.milestoneHoursTarget}h to unlock your first scratch card
              </div>
            </>
          )}
        </button>
      </div>

      {/* Welcome Back — Break Reason Modal on Clock In */}
      {showGapModal && snapshot.recentGap && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#11141C] border border-[#2A3142] rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#9D8DF1]">
                  Study Clock Started · Welcome Back
                </div>
                <h3 className="text-base font-semibold text-white mt-1">
                  What were you doing while away?
                </h3>
                <p className="text-xs text-[#8A94A6] mt-1">
                  You were clocked out for{' '}
                  <span className="font-mono text-white font-semibold">
                    {formatHoursMinutesFromMinutes(snapshot.recentGap.gapMinutes)}
                  </span>{' '}
                  ({formatLocalTime(snapshot.recentGap.fromMs)} –{' '}
                  {formatLocalTime(snapshot.recentGap.toMs)}). Tag it to update your non-study
                  log:
                </p>
              </div>
              <button
                type="button"
                onClick={handleSkipGap}
                className="text-[#8A94A6] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {snapshot.timeBank.categories
                .filter((c) => c.key !== 'sleep')
                .map((cat) => (
                  <button
                    key={cat.key}
                    onClick={() => handleTagGap(cat.key)}
                    className="text-left px-3.5 py-2.5 rounded-xl bg-[#171B26] hover:bg-[#9D8DF1]/20 border border-[#2A3142] hover:border-[#9D8DF1]/45 text-xs font-medium text-white transition-colors"
                  >
                    {cat.label}
                  </button>
                ))}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleSkipGap}
                className="px-4 py-2 rounded-lg text-xs text-[#8A94A6] hover:text-white"
              >
                Skip / Not a Non-Study Break
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Apply Holiday Modal */}
      {showHolidayModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleApplyHolidayModal}
            className="w-full max-w-md bg-[#11141C] border border-[#2A3142] rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">Apply for Leave / Holiday</h3>
                <p className="text-xs text-[#8A94A6] mt-1">
                  Your study streak is preserved on holiday dates even if you do not clock in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHolidayModal(false)}
                className="text-[#8A94A6] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#8A94A6] mb-1">From Date</label>
                <input
                  type="date"
                  required
                  value={holStart}
                  onChange={(e) => setHolStart(e.target.value)}
                  className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#8A94A6] mb-1">To Date</label>
                <input
                  type="date"
                  required
                  value={holEnd}
                  onChange={(e) => setHolEnd(e.target.value)}
                  className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#8A94A6] mb-1">Reason</label>
              <input
                type="text"
                placeholder="e.g., Family function / Rest day"
                value={holReason}
                onChange={(e) => setHolReason(e.target.value)}
                className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
              />
            </div>

            {holError && <div className="text-xs text-[#F87171]">{holError}</div>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowHolidayModal(false)}
                className="px-4 py-2 rounded-lg text-xs text-[#8A94A6] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#34D399] text-[#0B0D12] text-xs font-semibold"
              >
                Apply Holiday
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
