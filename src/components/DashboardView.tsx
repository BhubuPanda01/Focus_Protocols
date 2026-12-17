import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CalendarOff,
  Coffee,
  Flame,
  Gift,
  Pause,
  Play,
  Plus,
  Quote,
  Square,
  Target,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { BREAK_TAG_OPTIONS } from '../engines/countdown';
import { BreakSegment, BreakTagKey, DashboardSnapshot } from '../shared/types';
import {
  formatClockTimer,
  formatDecimalHours,
  formatHoursMinutesFromMinutes,
  formatHoursMinutesFromMs,
  formatLocalTime,
} from '../utils/format';
import { getDailyQuote } from '../utils/quotes';

interface DashboardViewProps {
  snapshot: DashboardSnapshot;
  liveElapsedMs: number;
  onClockIn: (note: string) => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onClockOut: () => Promise<void>;
  onDismissRecovery: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onNavigate: (tab: 'dashboard' | 'rewards' | 'history' | 'badges' | 'settings') => void;
}

function formatAwayLabel(gapSeconds: number): string {
  if (gapSeconds < 60) {
    return `${gapSeconds}s`;
  }
  const totalMin = Math.round(gapSeconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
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

  // Break Breakdown Modal state
  const [showBreakModal, setShowBreakModal] = useState(false);
  const [segments, setSegments] = useState<BreakSegment[]>([]);
  const [selectedTag, setSelectedTag] = useState<BreakTagKey>('meals');
  const [segmentMinutes, setSegmentMinutes] = useState<number>(15);
  const [breakFeedback, setBreakFeedback] = useState<string | null>(null);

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

  // Open Break Breakdown modal whenever we are RUNNING after a previous Clock-Out gap
  useEffect(() => {
    if (
      snapshot.activeSession.status === 'RUNNING' &&
      snapshot.recentGap &&
      snapshot.recentGap.fromMs !== handledGapFromMs &&
      !showBreakModal
    ) {
      setSegments([]);
      setSelectedTag('meals');
      setSegmentMinutes(Math.max(1, Math.min(30, snapshot.recentGap.gapMinutes)));
      setShowBreakModal(true);
    }
  }, [
    snapshot.activeSession.status,
    snapshot.recentGap,
    handledGapFromMs,
    showBreakModal,
  ]);

  const { activeSession, countdown, streak } = snapshot;
  const isRunning = activeSession.status === 'RUNNING';
  const isPaused = activeSession.status === 'PAUSED';
  const isIdle = activeSession.status === 'IDLE';

  const markGapHandled = (fromMs: number) => {
    setHandledGapFromMs(fromMs);
    try {
      localStorage.setItem('mission_last_handled_gap_from_ms', String(fromMs));
    } catch {
      // ignore
    }
  };

  const handleAction = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const handleClockInClick = async () => {
    await handleAction(() => onClockIn(noteInput));
  };

  const totalGapMinutes = snapshot.recentGap ? Math.max(1, snapshot.recentGap.gapMinutes) : 0;
  const allocatedMinutes = segments.reduce((sum, s) => sum + s.minutes, 0);
  const remainingMinutes = Math.max(0, totalGapMinutes - allocatedMinutes);

  const handleAddSegment = () => {
    const mins = Math.max(1, Math.floor(segmentMinutes || 0));
    const tagOpt = BREAK_TAG_OPTIONS.find((t) => t.key === selectedTag);
    if (!tagOpt) return;
    setSegments((prev) => [...prev, { tagKey: tagOpt.key, tagLabel: tagOpt.label, minutes: mins }]);
    const nextRem = Math.max(0, remainingMinutes - mins);
    if (nextRem > 0) {
      setSegmentMinutes(nextRem);
    }
  };

  const handleQuickAssignAll = async (tagKey: BreakTagKey) => {
    if (!snapshot.recentGap) return;
    const tagOpt = BREAK_TAG_OPTIONS.find((t) => t.key === tagKey);
    if (!tagOpt) return;
    await window.missionAPI.saveBreakLog(snapshot.recentGap.fromMs, snapshot.recentGap.toMs, [
      { tagKey: tagOpt.key, tagLabel: tagOpt.label, minutes: totalGapMinutes },
    ]);
    markGapHandled(snapshot.recentGap.fromMs);
    setShowBreakModal(false);
    setBreakFeedback(
      `Break logged: ${formatAwayLabel(snapshot.recentGap.gapSeconds)} · ${tagOpt.label}`
    );
    await onRefresh();
  };

  const handleSaveSplitBreak = async () => {
    if (!snapshot.recentGap || segments.length === 0) return;
    await window.missionAPI.saveBreakLog(
      snapshot.recentGap.fromMs,
      snapshot.recentGap.toMs,
      segments
    );
    markGapHandled(snapshot.recentGap.fromMs);
    setShowBreakModal(false);
    setBreakFeedback(
      `Break breakdown saved (${segments.map((s) => `${s.minutes}m ${s.tagLabel}`).join(', ')}).`
    );
    await onRefresh();
  };

  const handleSkipBreak = () => {
    if (snapshot.recentGap) {
      markGapHandled(snapshot.recentGap.fromMs);
    }
    setShowBreakModal(false);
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

  const liveDeltaMs =
    activeSession.status === 'RUNNING' ? Math.max(0, liveElapsedMs - activeSession.elapsedMs) : 0;
  const liveTotalFocusedMs = snapshot.totalFocusedMs + liveDeltaMs;
  const liveTodayFocusedMs = snapshot.todayFocusedMs + liveDeltaMs;
  const liveTargetRemainingHours = Math.max(
    0,
    countdown.targetStudyHours - liveTotalFocusedMs / 3600000
  );
  const extraHoursNeeded = liveTargetRemainingHours - countdown.plannedRemainingStudyHours;
  const isRecordBrokenLive =
    snapshot.personalRecord.previousBestDayMs > 0 &&
    liveTodayFocusedMs > snapshot.personalRecord.previousBestDayMs;

  const dailyTargetMs = Math.max(1, snapshot.settings.dailyStudyTargetHours || 13) * 3600000;
  const dailyProgressPct = Math.min(100, (liveTodayFocusedMs / dailyTargetMs) * 100);
  const nowDt = new Date(countdown.nowMs);
  const todayFormatted = `${String(nowDt.getDate()).padStart(2, '0')}-${String(
    nowDt.getMonth() + 1
  ).padStart(2, '0')}-${nowDt.getFullYear()}`;
  const dailyQuote = getDailyQuote(countdown.nowMs);

  // Weekly 7-day consistency bars (including live today's minutes)
  const weeklyBars = streak.recentDays.slice(-7).map((d, idx, arr) => {
    const isTodayBar = idx === arr.length - 1;
    const minutes = isTodayBar
      ? Math.max(d.studyMinutes, Math.floor(snapshot.todayFocusedMs / 60000))
      : d.studyMinutes;
    const hours = Math.round((minutes / 60) * 10) / 10;
    const [yy, mm, dd] = d.dateKey.split('-').map(Number);
    const dayLabel = new Date(yy, (mm || 1) - 1, dd || 1).toLocaleDateString([], {
      weekday: 'short',
    });
    return {
      ...d,
      minutes,
      hours,
      dayLabel,
      qualifiesLive: minutes >= streak.dailyThresholdMinutes,
    };
  });
  const maxBarHours = Math.max(
    snapshot.settings.dailyStudyTargetHours || 13,
    ...weeklyBars.map((b) => b.hours),
    1
  );
  const liveWeeklyTotalHours =
    Math.round(weeklyBars.reduce((sum, b) => sum + b.hours, 0) * 10) / 10;

  return (
    <div className="space-y-6">
      {breakFeedback && (
        <div className="flex items-center justify-between gap-3 text-xs text-[#34D399] bg-[#34D399]/10 border border-[#34D399]/25 rounded-xl px-4 py-2.5">
          <span>{breakFeedback}</span>
          <button
            onClick={() => setBreakFeedback(null)}
            className="text-[#34D399] hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Personal Best Daily Record Broken Banner */}
      {isRecordBrokenLive && (
        <div className="flex items-center justify-between gap-4 bg-[#F59E0B]/15 border border-[#F59E0B]/40 rounded-xl px-4 py-3 text-sm">
          <div className="flex items-center gap-3 text-[#FBBF24]">
            <Trophy className="w-5 h-5 shrink-0" />
            <span>
              <strong className="text-white">You broke your daily record!</strong> Today&apos;s
              study:{' '}
              <span className="font-mono font-semibold text-white">
                {formatHoursMinutesFromMs(liveTodayFocusedMs)}
              </span>{' '}
              (previous best:{' '}
              <span className="font-mono">
                {formatHoursMinutesFromMs(snapshot.personalRecord.previousBestDayMs)}
              </span>
              {snapshot.personalRecord.previousBestDateKey
                ? ` on ${snapshot.personalRecord.previousBestDateKey}`
                : ''}
              ).
            </span>
          </div>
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
      <section className="bg-[#10141E] border border-[#1F2738] rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2.5 text-xs font-medium text-[#FBBF24] tracking-wide uppercase">
              <span className="inline-block w-2 h-2 rounded-full bg-[#F59E0B]" />
              Kairo · {snapshot.settings.examName}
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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 lg:text-right border-t lg:border-t-0 pt-4 lg:pt-0 border-[#1A2130]">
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
                {liveTargetRemainingHours.toFixed(1)}h
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#8A94A6]">
                Extra Needed
              </div>
              {extraHoursNeeded > 0 ? (
                <div className="text-lg font-semibold font-mono text-[#F87171] mt-0.5">
                  +{extraHoursNeeded.toFixed(1)}h
                </div>
              ) : (
                <div className="text-lg font-semibold font-mono text-[#34D399] mt-0.5">
                  0.0h ({Math.abs(extraHoursNeeded).toFixed(1)}h ahead)
                </div>
              )}
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#8A94A6]">
                Overall Progress
              </div>
              <div className="text-lg font-semibold font-mono text-[#FBBF24] mt-0.5">
                {snapshot.overallProgressPercent.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Daily Motivation Quote */}
      <section className="bg-[#10141E] border border-[#1F2738] rounded-2xl px-5 py-4 flex items-start gap-3">
        <Quote className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-xs sm:text-sm text-[#E5E7EB] leading-relaxed">
            &ldquo;{dailyQuote.text}&rdquo;
          </p>
          <span className="text-[11px] text-[#8A94A6] shrink-0 font-medium">
            — {dailyQuote.author}
          </span>
        </div>
      </section>

      {/* CENTRAL SECTION: Clock-In/Out + Next Scratch Card Milestone */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-[#10141E] border border-[#1F2738] rounded-2xl p-6 flex flex-col justify-between space-y-6">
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
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FBBF24] text-xs font-medium hover:bg-[#F59E0B]/25 transition-colors"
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
                className="w-full bg-[#090B10] border border-[#1F2738] rounded-xl px-3.5 py-2 text-sm text-white placeholder-[#5A6478] focus:outline-none focus:border-[#F59E0B] disabled:opacity-60"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isIdle ? (
              <button
                disabled={busy}
                onClick={handleClockInClick}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#090B10] font-semibold text-sm transition-colors disabled:opacity-50"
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
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#161B28] hover:bg-[#1E2536] border border-[#2A3347] text-white font-medium text-sm transition-colors disabled:opacity-50"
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
        <section className="lg:col-span-5 bg-[#10141E] border border-[#1F2738] rounded-2xl p-6 flex flex-col justify-between space-y-5">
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
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161B28] border border-[#1F2738] text-xs font-medium text-white">
                <Flame className="w-3.5 h-3.5 text-[#FBBF24]" />
                {streak.currentStreak}d Streak
              </div>
            </div>
          </div>

          <div className="bg-[#161B28] border border-[#1F2738] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#8A94A6] font-medium">
                NEXT SCRATCH CARD (#{snapshot.nextMilestoneNumber})
              </span>
              <span className="font-mono text-[#FBBF24] font-semibold">
                {snapshot.milestoneProgressPercent.toFixed(0)}%
              </span>
            </div>

            <div className="text-sm font-mono text-white">
              {snapshot.currentCycleHours.toFixed(1)} / {snapshot.milestoneHoursTarget} HOURS
            </div>

            <div className="h-2 w-full bg-[#090B10] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#F59E0B] rounded-full transition-all duration-300"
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

      {/* LOWER SECTION: Today's Focus · Daily 13h Target · Latest Reward & Badges */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-[#10141E] border border-[#1F2738] rounded-2xl p-5 space-y-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs uppercase tracking-wider text-[#8A94A6]">
                Today&apos;s Focus
              </div>
              <button
                onClick={() => setShowHolidayModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#161B28] hover:bg-[#1F2738] border border-[#2A3347] text-[11px] text-[#34D399] font-medium transition-colors"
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
          onClick={() => onNavigate('settings')}
          className="text-left bg-[#10141E] hover:border-[#2E3850] border border-[#1F2738] rounded-2xl p-5 space-y-3 transition-colors"
        >
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-[#8A94A6]">
            <span>Daily Study Target</span>
            <Target className="w-3.5 h-3.5 text-[#FBBF24]" />
          </div>
          <div className="text-2xl font-semibold font-mono text-white">
            {formatDecimalHours(snapshot.todayFocusedMs)}h /{' '}
            {snapshot.settings.dailyStudyTargetHours || 13}h
          </div>
          <div className="h-1.5 w-full bg-[#090B10] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#34D399] rounded-full transition-all duration-300"
              style={{ width: `${dailyProgressPct}%` }}
            />
          </div>
        </button>

        <button
          onClick={() => onNavigate(snapshot.latestReward ? 'rewards' : 'badges')}
          className="text-left bg-[#10141E] hover:border-[#2E3850] border border-[#1F2738] rounded-2xl p-5 space-y-2 transition-colors"
        >
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-[#8A94A6]">
            <span>Latest Reward &amp; Badges</span>
            <Award className="w-3.5 h-3.5 text-[#FBBF24]" />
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

      {/* Away Today Card (Present Day Break Timings) */}
      <section className="bg-[#10141E] border border-[#1F2738] rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coffee className="w-4 h-4 text-[#FBBF24]" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8A94A6]">
              Away Today · <span className="font-mono text-white">{todayFormatted}</span>
            </h3>
          </div>
          <div className="text-sm font-mono font-semibold text-[#FBBF24]">
            {snapshot.todayAwaySeconds === 0
              ? '0m away'
              : `${formatAwayLabel(snapshot.todayAwaySeconds)} away`}
          </div>
        </div>

        {snapshot.todayBreaks.length === 0 ? (
          <div className="text-xs text-[#8A94A6]">
            No breaks logged yet for {todayFormatted}.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {snapshot.todayBreaks.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 bg-[#161B28]/70 border border-[#1F2738] rounded-xl px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-mono text-white font-medium">
                    {formatLocalTime(b.fromMs)} – {formatLocalTime(b.toMs)}
                  </div>
                  <div className="text-[11px] text-[#8A94A6] truncate mt-0.5">
                    {b.segments.map((s) => `${s.minutes}m ${s.tagLabel}`).join(' · ')}
                  </div>
                </div>
                <span className="font-mono text-[#FBBF24] shrink-0">
                  {formatAwayLabel(b.totalGapSeconds)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Weekly Consistency Bar Graph */}
      <section className="bg-[#10141E] border border-[#1F2738] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#FBBF24]" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8A94A6]">
              Weekly Consistency · Last 7 Days
            </h3>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="text-[#8A94A6]">
              Total:{' '}
              <span className="font-mono font-semibold text-white">
                {liveWeeklyTotalHours}h
              </span>
            </span>
            <span className="text-[#8A94A6]">
              Target:{' '}
              <span className="font-mono text-[#FBBF24]">
                {snapshot.settings.dailyStudyTargetHours || 13}h/day
              </span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-3 items-end h-36 pt-4 px-1">
          {weeklyBars.map((bar) => {
            const heightPct =
              bar.hours > 0 ? Math.max(8, Math.min(100, (bar.hours / maxBarHours) * 100)) : 4;
            const barColor = bar.qualifiesLive
              ? 'bg-[#F59E0B]'
              : bar.isHoliday
                ? 'bg-[#34D399]'
                : bar.hours > 0
                  ? 'bg-[#6366F1]'
                  : 'bg-[#1F2738]';

            return (
              <div
                key={bar.dateKey}
                title={`${bar.dateKey}: ${bar.hours}h${bar.isHoliday ? ' (Holiday)' : ''}`}
                className="flex flex-col items-center justify-end h-full gap-1.5"
              >
                <span className="text-[11px] font-mono text-[#E5E7EB]">
                  {bar.isHoliday && bar.hours === 0 ? 'HOL' : `${bar.hours}h`}
                </span>
                <div className="w-full max-w-[36px] flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all duration-300 ${barColor}`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <div className="text-[11px] text-[#8A94A6] font-medium">{bar.dayLabel}</div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#8A94A6] pt-1 border-t border-[#1A2130]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]" />
            Qualifying Day ({streak.dailyThresholdMinutes}m+)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#6366F1]" />
            Below Threshold
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#34D399]" />
            Planned Holiday
          </span>
        </div>
      </section>

      {/* Break Breakdown Modal on Re-Clock-In */}
      {showBreakModal && snapshot.recentGap && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#10141E] border border-[#2A3347] rounded-2xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FBBF24]">
                  Study Clock Started · Break Breakdown
                </div>
                <h3 className="text-base font-semibold text-white mt-1">
                  Why were you away for{' '}
                  <span className="font-mono text-[#FBBF24]">
                    {formatAwayLabel(snapshot.recentGap.gapSeconds)}
                  </span>
                  ?
                </h3>
                <p className="text-xs text-[#8A94A6] mt-0.5">
                  From {formatLocalTime(snapshot.recentGap.fromMs)} to{' '}
                  {formatLocalTime(snapshot.recentGap.toMs)}. Assign all at once or divide across
                  multiple tags.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSkipBreak}
                className="text-[#8A94A6] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1-Click Full Assign Pills */}
            <div className="space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-[#8A94A6]">
                Quick 1-Click Assign Entire Break
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BREAK_TAG_OPTIONS.map((tag) => (
                  <button
                    key={tag.key}
                    onClick={() => handleQuickAssignAll(tag.key)}
                    className="px-3 py-1.5 rounded-lg bg-[#161B28] hover:bg-[#F59E0B]/20 border border-[#2A3347] hover:border-[#F59E0B]/45 text-xs text-white transition-colors"
                  >
                    {tag.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Divide / Split Across Multiple Tags */}
            <div className="bg-[#161B28] border border-[#1F2738] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-white">Or Divide Time Across Tags</span>
                <span className="font-mono text-[#FBBF24]">
                  Remaining: {formatHoursMinutesFromMinutes(remainingMinutes)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value as BreakTagKey)}
                  className="flex-1 bg-[#090B10] border border-[#2A3347] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#F59E0B]"
                >
                  {BREAK_TAG_OPTIONS.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={segmentMinutes}
                  onChange={(e) => setSegmentMinutes(Number(e.target.value))}
                  className="w-20 bg-[#090B10] border border-[#2A3347] rounded-lg px-2.5 py-2 text-center font-mono text-xs text-white focus:outline-none focus:border-[#F59E0B]"
                />
                <span className="text-xs text-[#8A94A6]">min</span>
                <button
                  type="button"
                  onClick={handleAddSegment}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/40 text-[#FBBF24] text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>

              {segments.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {segments.map((seg, idx) => (
                    <div
                      key={`${seg.tagKey}-${idx}`}
                      className="flex items-center justify-between bg-[#090B10] border border-[#1F2738] rounded-lg px-3 py-1.5 text-xs"
                    >
                      <span className="text-white">{seg.tagLabel}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[#FBBF24]">{seg.minutes}m</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSegments((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-[#8A94A6] hover:text-[#F87171]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleSkipBreak}
                className="px-3 py-2 rounded-lg text-xs text-[#8A94A6] hover:text-white"
              >
                Skip
              </button>
              {segments.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveSplitBreak}
                  className="px-5 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#090B10] text-xs font-semibold"
                >
                  Save Break Breakdown ({segments.length})
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick Apply Holiday Modal */}
      {showHolidayModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleApplyHolidayModal}
            className="w-full max-w-md bg-[#10141E] border border-[#2A3347] rounded-2xl p-6 space-y-4 shadow-2xl"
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
                  className="w-full bg-[#090B10] border border-[#2A3347] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#8A94A6] mb-1">To Date</label>
                <input
                  type="date"
                  required
                  value={holEnd}
                  onChange={(e) => setHolEnd(e.target.value)}
                  className="w-full bg-[#090B10] border border-[#2A3347] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#F59E0B]"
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
                className="w-full bg-[#090B10] border border-[#2A3347] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#F59E0B]"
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
                className="px-4 py-2 rounded-lg bg-[#34D399] text-[#090B10] text-xs font-semibold"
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
