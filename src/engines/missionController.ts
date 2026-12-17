import {
  ActiveSessionState,
  AppSettings,
  BreakLogEntry,
  BreakSegment,
  ClockOutResult,
  DashboardSnapshot,
  EarnedBadge,
  HolidayEntry,
  RewardItem,
  ScratchCard,
  SessionAuditEntry,
  StudyGapSuggestion,
  StudySession,
} from '../shared/types';
import { computeExamCountdown, getLocalDateKey } from './countdown';
import { MissionDatabase } from './database';
import { computeEarnedMilestonesCount, selectNextReward } from './rewards';
import { computeStreakStats, evaluateNewlyEarnedBadges } from './streaksAndBadges';

export class MissionController {
  constructor(private db: MissionDatabase) {}

  // ---- Timer Engine (Timestamp-Based) ----

  getActiveSession(nowMs: number = Date.now()): ActiveSessionState {
    const raw = this.db.getRawActiveSession();
    let elapsedMs = 0;

    if (raw.status === 'RUNNING' && raw.startedAtMs !== null) {
      elapsedMs = Math.max(0, nowMs - raw.startedAtMs - raw.totalPausedMs);
    } else if (raw.status === 'PAUSED' && raw.startedAtMs !== null && raw.pausedAtMs !== null) {
      elapsedMs = Math.max(0, raw.pausedAtMs - raw.startedAtMs - raw.totalPausedMs);
    }

    return {
      ...raw,
      elapsedMs,
    };
  }

  clockIn(note = '', nowMs: number = Date.now()): ActiveSessionState {
    const current = this.db.getRawActiveSession();
    if (current.status !== 'IDLE') {
      throw new Error('A study session is already active. Clock out before starting a new one.');
    }

    const sessionId = `ses-${nowMs}-${Math.random().toString(36).slice(2, 8)}`;
    const nextState: Omit<ActiveSessionState, 'elapsedMs'> = {
      status: 'RUNNING',
      sessionId,
      startedAtMs: nowMs,
      pausedAtMs: null,
      totalPausedMs: 0,
      lastHeartbeatMs: nowMs,
      suspendedAtMs: null,
      recoveryReason: 'NONE',
      note: note.trim(),
    };

    this.db.updateActiveSession(nextState, true);
    return this.getActiveSession(nowMs);
  }

  pauseSession(nowMs: number = Date.now()): ActiveSessionState {
    const current = this.db.getRawActiveSession();
    if (current.status !== 'RUNNING' || current.startedAtMs === null) {
      throw new Error('No running session to pause.');
    }

    const nextState: Omit<ActiveSessionState, 'elapsedMs'> = {
      ...current,
      status: 'PAUSED',
      pausedAtMs: nowMs,
      lastHeartbeatMs: nowMs,
    };

    this.db.updateActiveSession(nextState, true);
    return this.getActiveSession(nowMs);
  }

  resumeSession(nowMs: number = Date.now()): ActiveSessionState {
    const current = this.db.getRawActiveSession();
    if (current.status !== 'PAUSED' || current.pausedAtMs === null) {
      throw new Error('No paused session to resume.');
    }

    const additionalPauseMs = Math.max(0, nowMs - current.pausedAtMs);
    const nextState: Omit<ActiveSessionState, 'elapsedMs'> = {
      ...current,
      status: 'RUNNING',
      pausedAtMs: null,
      totalPausedMs: current.totalPausedMs + additionalPauseMs,
      lastHeartbeatMs: nowMs,
      suspendedAtMs: null,
      recoveryReason: 'NONE',
    };

    this.db.updateActiveSession(nextState, true);
    return this.getActiveSession(nowMs);
  }

  updateActiveNote(note: string): ActiveSessionState {
    const current = this.db.getRawActiveSession();
    if (current.status === 'IDLE') {
      throw new Error('No active session.');
    }
    this.db.updateActiveSession({ ...current, note: note.trim() }, true);
    return this.getActiveSession();
  }

  heartbeat(nowMs: number = Date.now()): void {
    const current = this.db.getRawActiveSession();
    if (current.status === 'IDLE') return;
    this.db.updateActiveSession({ ...current, lastHeartbeatMs: nowMs }, true);
  }

  onSystemSuspend(nowMs: number = Date.now()): ActiveSessionState {
    const current = this.db.getRawActiveSession();
    if (current.status === 'RUNNING') {
      const nextState: Omit<ActiveSessionState, 'elapsedMs'> = {
        ...current,
        status: 'PAUSED',
        pausedAtMs: nowMs,
        suspendedAtMs: nowMs,
        lastHeartbeatMs: nowMs,
        recoveryReason: 'SYSTEM_SLEEP',
      };
      this.db.updateActiveSession(nextState, true);
    }
    return this.getActiveSession(nowMs);
  }

  recoverOnStartup(nowMs: number = Date.now()): ActiveSessionState {
    const current = this.db.getRawActiveSession();
    if (current.status === 'RUNNING') {
      this.db.updateActiveSession(
        {
          ...current,
          lastHeartbeatMs: nowMs,
          recoveryReason: 'CRASH_RECOVERY',
        },
        true
      );
    }
    return this.getActiveSession(nowMs);
  }

  dismissRecoveryBanner(): ActiveSessionState {
    const current = this.db.getRawActiveSession();
    if (current.recoveryReason !== 'NONE') {
      this.db.updateActiveSession({ ...current, recoveryReason: 'NONE' }, true);
    }
    return this.getActiveSession();
  }

  clockOut(nowMs: number = Date.now()): ClockOutResult {
    const current = this.db.getRawActiveSession();
    if (current.status === 'IDLE' || current.startedAtMs === null || !current.sessionId) {
      throw new Error('No active study session to clock out.');
    }

    let finalTotalPausedMs = current.totalPausedMs;
    if (current.status === 'PAUSED' && current.pausedAtMs !== null) {
      finalTotalPausedMs += Math.max(0, nowMs - current.pausedAtMs);
    }

    const durationMs = Math.max(0, nowMs - current.startedAtMs - finalTotalPausedMs);
    const session: StudySession = {
      id: current.sessionId,
      dateKey: getLocalDateKey(current.startedAtMs),
      startedAtMs: current.startedAtMs,
      endedAtMs: nowMs,
      totalPausedMs: finalTotalPausedMs,
      durationMs,
      note: current.note,
      isCorrected: false,
      createdAtMs: nowMs,
    };

    return this.db.runTransaction(() => {
      this.db.insertStudySession(session, true);
      this.db.updateActiveSession(
        {
          status: 'IDLE',
          sessionId: null,
          startedAtMs: null,
          pausedAtMs: null,
          totalPausedMs: 0,
          lastHeartbeatMs: null,
          suspendedAtMs: null,
          recoveryReason: 'NONE',
          note: '',
        },
        false
      );

      const { newlyUnlockedCards, newlyEarnedBadges } = this.evaluateMilestonesAndBadgesInTx(nowMs);
      return {
        session,
        newlyUnlockedCards,
        newlyEarnedBadges,
      };
    });
  }

  private evaluateMilestonesAndBadgesInTx(nowMs: number): {
    newlyUnlockedCards: ScratchCard[];
    newlyEarnedBadges: EarnedBadge[];
  } {
    const settings = this.db.getSettings();
    const totalFocusedMs = this.db.getTotalFocusedMs();
    const totalFocusedHours = totalFocusedMs / 3600000;

    // 1. Scratch cards
    const earnedMilestones = computeEarnedMilestonesCount(
      totalFocusedMs,
      settings.rewardMilestoneHours
    );
    const existingCards = this.db.getAllScratchCards();
    const existingMilestones = new Set(existingCards.map((c) => c.milestoneNumber));
    const allRewards = this.db.getAllRewards();
    const newlyUnlockedCards: ScratchCard[] = [];

    for (let m = 1; m <= earnedMilestones; m++) {
      if (!existingMilestones.has(m)) {
        const chosen = selectNextReward(allRewards, [...existingCards, ...newlyUnlockedCards]);
        const card: ScratchCard = {
          id: `card-${m}-${nowMs}`,
          milestoneNumber: m,
          requiredHours: m * settings.rewardMilestoneHours,
          unlockedAtMs: nowMs,
          scratchedAtMs: null,
          redeemedAtMs: null,
          rewardId: chosen.id,
          rewardTitle: chosen.title,
          rewardCategory: chosen.category,
          rewardDurationMinutes: chosen.durationMinutes,
          rewardDescription: chosen.description,
        };
        this.db.insertScratchCard(card, true);
        newlyUnlockedCards.push(card);
      }
    }

    // 2. Streaks & Badges
    const sessions = this.db.getAllStudySessions();
    const holidayKeys = new Set(this.db.getHolidays().map((h) => h.dateKey));
    const dailyStudyHours = Math.max(1, Math.min(24, settings.dailyStudyTargetHours || 13));
    const streak = computeStreakStats(
      sessions,
      settings.dailyStreakThresholdMinutes,
      Math.round(dailyStudyHours * 7 * 10) / 10,
      nowMs,
      holidayKeys
    );
    const existingBadges = this.db.getEarnedBadges();
    const existingBadgeIds = new Set(existingBadges.map((b) => b.badgeId));

    const newlyEarnedBadges = evaluateNewlyEarnedBadges(
      existingBadgeIds,
      streak,
      totalFocusedHours,
      sessions.length,
      nowMs
    );

    for (const badge of newlyEarnedBadges) {
      this.db.insertEarnedBadge(badge, true);
    }

    return { newlyUnlockedCards, newlyEarnedBadges };
  }

  // ---- Session History & Audit ----

  correctSession(
    sessionId: string,
    newStartedAtMs: number,
    newEndedAtMs: number,
    newTotalPausedMs: number,
    reason: string,
    nowMs: number = Date.now()
  ): StudySession {
    const updated = this.db.correctStudySession(
      sessionId,
      newStartedAtMs,
      newEndedAtMs,
      newTotalPausedMs,
      reason,
      nowMs
    );
    this.db.runTransaction(() => {
      this.evaluateMilestonesAndBadgesInTx(nowMs);
    });
    return updated;
  }

  getSessions(): StudySession[] {
    return this.db.getAllStudySessions();
  }

  getAuditLog(): SessionAuditEntry[] {
    return this.db.getAuditLog();
  }

  // ---- Settings ----

  saveSettings(next: AppSettings): AppSettings {
    const targetH = Math.max(1, Math.min(24, Number(next.dailyStudyTargetHours) || 13));
    return this.db.saveSettings({
      ...next,
      dailyStudyTargetHours: targetH,
    });
  }

  // ---- Break Logs (Re-Clock-In Breakdown) ----

  saveBreakLog(
    fromMs: number,
    toMs: number,
    segments: BreakSegment[],
    nowMs: number = Date.now()
  ): BreakLogEntry {
    const cleanSegments = segments.filter((s) => s.minutes > 0);
    if (cleanSegments.length === 0) {
      throw new Error('Add at least one break segment with duration > 0 minutes.');
    }
    const totalGapSeconds = Math.max(1, Math.round((toMs - fromMs) / 1000));
    const entry: BreakLogEntry = {
      id: `brk-${nowMs}-${Math.random().toString(36).slice(2, 8)}`,
      dateKey: getLocalDateKey(toMs),
      fromMs,
      toMs,
      totalGapSeconds,
      segments: cleanSegments,
      createdAtMs: nowMs,
    };
    return this.db.insertBreakLog(entry);
  }

  getBreakLogs(limit = 200): BreakLogEntry[] {
    return this.db.getBreakLogs(limit);
  }

  // ---- Rewards & Scratch Cards ----

  getRewards(): RewardItem[] {
    return this.db.getAllRewards();
  }

  saveReward(reward: RewardItem): RewardItem {
    return this.db.upsertReward(reward);
  }

  deleteCustomReward(id: string): void {
    this.db.deleteCustomReward(id);
  }

  getScratchCards(): ScratchCard[] {
    return this.db.getAllScratchCards();
  }

  scratchCard(cardId: string, nowMs: number = Date.now()): ScratchCard | null {
    return this.db.markScratchCardScratched(cardId, nowMs);
  }

  redeemCard(cardId: string, nowMs: number = Date.now()): ScratchCard | null {
    return this.db.markScratchCardRedeemed(cardId, nowMs);
  }

  getEarnedBadges(): EarnedBadge[] {
    return this.db.getEarnedBadges();
  }

  // ---- Holiday / Leave System ----

  getHolidays(): HolidayEntry[] {
    return this.db.getHolidays();
  }

  applyHolidayRange(
    startDateKey: string,
    endDateKey: string,
    reason: string,
    nowMs: number = Date.now()
  ): HolidayEntry[] {
    if (!startDateKey || !endDateKey) {
      throw new Error('Start and end dates are required.');
    }
    if (endDateKey < startDateKey) {
      throw new Error('End date cannot be earlier than start date.');
    }

    const [sy, sm, sd] = startDateKey.split('-').map(Number);
    const [ey, em, ed] = endDateKey.split('-').map(Number);
    const startDt = new Date(sy, (sm || 1) - 1, sd || 1);
    const endDt = new Date(ey, (em || 1) - 1, ed || 1);
    const diffDays = Math.round((endDt.getTime() - startDt.getTime()) / 86400000) + 1;
    if (diffDays > 60) {
      throw new Error('Cannot apply for more than 60 consecutive holiday days at once.');
    }

    const cleanReason = reason.trim() || 'Planned Holiday / Leave';
    const created: HolidayEntry[] = [];

    this.db.runTransaction(() => {
      for (let i = 0; i < diffDays; i++) {
        const dt = new Date(sy, (sm || 1) - 1, (sd || 1) + i);
        const key = getLocalDateKey(dt.getTime());
        const entry: HolidayEntry = { dateKey: key, reason: cleanReason, createdAtMs: nowMs };
        this.db.upsertHoliday(entry, true);
        created.push(entry);
      }
    });

    return created;
  }

  removeHoliday(dateKey: string): void {
    this.db.deleteHoliday(dateKey);
  }

  resetAllData(): void {
    this.db.resetAllData();
  }

  // ---- Dashboard Snapshot ----

  getDashboardSnapshot(nowMs: number = Date.now()): DashboardSnapshot {
    const settings = this.db.getSettings();
    const countdown = computeExamCountdown(settings, nowMs);
    const activeSession = this.getActiveSession(nowMs);
    const todayKey = getLocalDateKey(nowMs);

    const committedTotalMs = this.db.getTotalFocusedMs();
    const committedTodayMs = this.db.getTodayFocusedMs(todayKey);

    const totalFocusedMs = committedTotalMs + activeSession.elapsedMs;
    const todayFocusedMs = committedTodayMs + activeSession.elapsedMs;

    const totalFocusedHours = totalFocusedMs / 3600000;
    const milestoneHours = Math.max(1, settings.rewardMilestoneHours);
    const completedMilestones = computeEarnedMilestonesCount(totalFocusedMs, milestoneHours);
    const nextMilestoneNumber = completedMilestones + 1;
    const currentCycleHours = Math.max(0, totalFocusedHours - completedMilestones * milestoneHours);
    const hoursRemainingToNextReward = Math.max(0, milestoneHours - currentCycleHours);
    const milestoneProgressPercent = Math.min(
      100,
      Math.round((currentCycleHours / milestoneHours) * 1000) / 10
    );

    const overallProgressPercent = Math.min(
      100,
      Math.round((totalFocusedHours / Math.max(1, countdown.targetStudyHours)) * 1000) / 10
    );
    const totalStudyHoursRemaining = Math.max(0, countdown.targetStudyHours - totalFocusedHours);

    const sessions = this.db.getAllStudySessions();
    const holidays = this.db.getHolidays();
    const holidayKeys = new Set(holidays.map((h) => h.dateKey));
    const dailyStudyHours = Math.max(1, Math.min(24, settings.dailyStudyTargetHours || 13));
    const streak = computeStreakStats(
      sessions,
      settings.dailyStreakThresholdMinutes,
      Math.round(dailyStudyHours * 7 * 10) / 10,
      nowMs,
      holidayKeys
    );

    const cards = this.db.getAllScratchCards();
    const unscratchedCardsCount = cards.filter((c) => !c.scratchedAtMs).length;
    const latestReward = cards.length > 0 ? cards[0] : null;
    const recentBadges = this.db.getEarnedBadges().slice(0, 4);

    // Detect ANY gap > 0 seconds (up to 12h) since the latest completed session
    let recentGap: StudyGapSuggestion | null = null;
    if (sessions.length > 0) {
      const latestCompleted = sessions[0]; // sorted DESC by startedAtMs
      const gapEndMs =
        activeSession.status !== 'IDLE' && activeSession.startedAtMs !== null
          ? activeSession.startedAtMs
          : nowMs;
      const gapSeconds = Math.floor((gapEndMs - latestCompleted.endedAtMs) / 1000);
      if (gapSeconds >= 1 && gapSeconds <= 12 * 3600) {
        recentGap = {
          gapSeconds,
          gapMinutes: Math.max(1, Math.round(gapSeconds / 60)),
          fromMs: latestCompleted.endedAtMs,
          toMs: gapEndMs,
        };
      }
    }

    const todayBreaks = this.db.getBreakLogs(200).filter((b) => b.dateKey === todayKey);
    const todayAwaySeconds = todayBreaks.reduce((sum, b) => sum + b.totalGapSeconds, 0);

    // Personal Best Daily Record (across all past days before todayKey)
    const pastDailyTotals = new Map<string, number>();
    for (const s of sessions) {
      if (s.dateKey < todayKey) {
        pastDailyTotals.set(s.dateKey, (pastDailyTotals.get(s.dateKey) || 0) + s.durationMs);
      }
    }
    let previousBestDayMs = 0;
    let previousBestDateKey: string | null = null;
    for (const [dKey, ms] of pastDailyTotals.entries()) {
      if (ms > previousBestDayMs) {
        previousBestDayMs = ms;
        previousBestDateKey = dKey;
      }
    }
    const personalRecord = {
      previousBestDayMs,
      previousBestDateKey,
      isRecordBrokenToday: previousBestDayMs > 0 && todayFocusedMs > previousBestDayMs,
    };

    return {
      settings,
      countdown,
      activeSession,
      holidays,
      recentGap,
      todayBreaks,
      todayAwaySeconds,
      personalRecord,
      totalFocusedMs,
      todayFocusedMs,
      totalCompletedSessions: sessions.length,
      nextMilestoneNumber,
      milestoneHoursTarget: milestoneHours,
      currentCycleHours,
      hoursRemainingToNextReward,
      milestoneProgressPercent,
      overallProgressPercent,
      totalStudyHoursRemaining,
      streak,
      unscratchedCardsCount,
      latestReward,
      recentBadges,
    };
  }
}
