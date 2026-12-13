import {
  ActiveNonStudyState,
  ActiveSessionState,
  AppSettings,
  ClockOutResult,
  CreditUnusedResult,
  DashboardSnapshot,
  EarnedBadge,
  HolidayEntry,
  NonStudyCategoryKey,
  RewardItem,
  ScratchCard,
  SessionAuditEntry,
  SleepLogState,
  StudyGapSuggestion,
  StudySession,
  TimeBankTransaction,
} from '../shared/types';
import {
  computeExamCountdown,
  getDailyStudyAllocationMinutes,
  getLocalDateKey,
} from './countdown';
import { MissionDatabase } from './database';
import { computeEarnedMilestonesCount, selectNextReward } from './rewards';
import { computeStreakStats, evaluateNewlyEarnedBadges } from './streaksAndBadges';
import {
  buildDailyTimeBudgetSummary,
  computeCreditableMinutes,
  validateTimeBudget,
} from './timeBudget';

// ClockOutResult and CreditUnusedResult imported from ../shared/types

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
    const dailyStudyHours = getDailyStudyAllocationMinutes(settings.nonStudyCategories) / 60;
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

  // ---- Time Budget & Flexible Time Bank ----

  saveSettings(next: AppSettings): AppSettings {
    const validation = validateTimeBudget(next.nonStudyCategories);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid 24-hour time budget.');
    }
    return this.db.saveSettings(next);
  }

  logAndCreditNonStudyUnused(
    categoryKey: NonStudyCategoryKey,
    actualUsedMinutes: number,
    note = '',
    nowMs: number = Date.now()
  ): CreditUnusedResult {
    const settings = this.db.getSettings();
    const category = settings.nonStudyCategories.find((c) => c.key === categoryKey);
    if (!category) {
      throw new Error('Unknown non-study category.');
    }

    const dateKey = getLocalDateKey(nowMs);

    return this.db.runTransaction(() => {
      const usages = this.db.getDailyCategoryUsages(dateKey);
      const existing = usages.find((u) => u.categoryKey === categoryKey);
      const alreadyCredited = existing?.creditedToBankMinutes ?? 0;

      const evalResult = computeCreditableMinutes(category, actualUsedMinutes, alreadyCredited);
      if (!evalResult.valid) {
        throw new Error(evalResult.error || 'Cannot credit unused minutes.');
      }

      const credit = evalResult.creditableMinutes;
      this.db.upsertDailyCategoryUsage(
        {
          dateKey,
          categoryKey,
          actualMinutes: Math.round(actualUsedMinutes),
          creditedToBankMinutes: alreadyCredited + credit,
        },
        true
      );

      let newBalance = this.db.getTimeBankBalanceMinutes();
      if (credit > 0) {
        newBalance += credit;
        const tx: TimeBankTransaction = {
          id: `tb-${nowMs}-${Math.random().toString(36).slice(2, 8)}`,
          dateKey,
          type: 'CREDIT_FROM_NON_STUDY',
          categoryKey,
          categoryLabel: category.label,
          minutes: credit,
          balanceAfterMinutes: newBalance,
          note: note.trim() || `Unused ${category.label} time credited`,
          createdAtMs: nowMs,
        };
        this.db.insertTimeBankTransaction(tx, true);
      }

      return {
        creditedMinutes: credit,
        newBalanceMinutes: newBalance,
        healthWarning: evalResult.healthWarning,
      };
    });
  }

  transferTimeBankToStudy(
    minutes: number,
    note = '',
    nowMs: number = Date.now()
  ): TimeBankTransaction {
    const safeMinutes = Math.round(minutes);
    if (!Number.isFinite(safeMinutes) || safeMinutes <= 0) {
      throw new Error('Transfer duration must be greater than 0 minutes.');
    }

    const dateKey = getLocalDateKey(nowMs);

    return this.db.runTransaction(() => {
      const currentBalance = this.db.getTimeBankBalanceMinutes();
      if (safeMinutes > currentBalance) {
        throw new Error(
          `Insufficient Flexible Time Bank balance (${currentBalance}m available, requested ${safeMinutes}m).`
        );
      }

      const settings = this.db.getSettings();
      const baseStudy = getDailyStudyAllocationMinutes(settings.nonStudyCategories);
      const alreadyTransferredToday = this.db.getTodayTransferredToStudyMinutes(dateKey);
      if (baseStudy + alreadyTransferredToday + safeMinutes > 1440) {
        throw new Error('Transfer would exceed the physical 24-hour limit for today.');
      }

      const newBalance = currentBalance - safeMinutes;
      const tx: TimeBankTransaction = {
        id: `tb-${nowMs}-${Math.random().toString(36).slice(2, 8)}`,
        dateKey,
        type: 'TRANSFER_TO_STUDY',
        categoryKey: null,
        categoryLabel: 'Study Allocation',
        minutes: safeMinutes,
        balanceAfterMinutes: newBalance,
        note: note.trim() || 'Transferred from Flexible Time Bank to Study Allocation',
        createdAtMs: nowMs,
      };
      this.db.insertTimeBankTransaction(tx, true);
      return tx;
    });
  }

  getTimeBankTransactions(limit = 100): TimeBankTransaction[] {
    return this.db.getTimeBankTransactions(limit);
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

  // ---- Non-Study Break Timer ----

  getActiveNonStudy(nowMs: number = Date.now()): ActiveNonStudyState {
    const raw = this.db.getRawActiveNonStudy();
    const elapsedMs =
      raw.status === 'RUNNING' && raw.startedAtMs !== null
        ? Math.max(0, nowMs - raw.startedAtMs)
        : 0;
    return { ...raw, elapsedMs };
  }

  startNonStudyBreak(
    categoryKey: NonStudyCategoryKey,
    note = '',
    nowMs: number = Date.now()
  ): ActiveNonStudyState {
    const current = this.db.getRawActiveNonStudy();
    if (current.status === 'RUNNING') {
      throw new Error(`Already timing "${current.categoryLabel}". Stop it before starting another.`);
    }
    const settings = this.db.getSettings();
    const cat = settings.nonStudyCategories.find((c) => c.key === categoryKey);
    if (!cat) {
      throw new Error('Unknown non-study category.');
    }

    this.db.updateActiveNonStudy(
      {
        status: 'RUNNING',
        categoryKey,
        categoryLabel: cat.label,
        startedAtMs: nowMs,
        note: note.trim(),
      },
      true
    );
    return this.getActiveNonStudy(nowMs);
  }

  stopNonStudyBreak(nowMs: number = Date.now()): {
    categoryKey: NonStudyCategoryKey;
    categoryLabel: string;
    loggedMinutes: number;
    totalActualMinutesToday: number;
  } {
    const current = this.db.getRawActiveNonStudy();
    if (current.status !== 'RUNNING' || !current.categoryKey || current.startedAtMs === null) {
      throw new Error('No active non-study break timer.');
    }

    const loggedMinutes = Math.max(1, Math.round((nowMs - current.startedAtMs) / 60000));
    const dateKey = getLocalDateKey(nowMs);
    const categoryKey = current.categoryKey;
    const categoryLabel = current.categoryLabel;

    return this.db.runTransaction(() => {
      const usages = this.db.getDailyCategoryUsages(dateKey);
      const existing = usages.find((u) => u.categoryKey === categoryKey);
      const totalActualMinutesToday = (existing?.actualMinutes ?? 0) + loggedMinutes;

      this.db.upsertDailyCategoryUsage(
        {
          dateKey,
          categoryKey,
          actualMinutes: totalActualMinutesToday,
          creditedToBankMinutes: existing?.creditedToBankMinutes ?? 0,
        },
        true
      );

      this.db.updateActiveNonStudy(
        {
          status: 'IDLE',
          categoryKey: null,
          categoryLabel: '',
          startedAtMs: null,
          note: '',
        },
        false
      );

      return {
        categoryKey,
        categoryLabel,
        loggedMinutes,
        totalActualMinutesToday,
      };
    });
  }

  // ---- Shutdown-Safe Sleep Tracker ----

  getSleepState(): SleepLogState {
    return this.db.getSleepState();
  }

  startSleep(nowMs: number = Date.now()): SleepLogState {
    const state: SleepLogState = {
      isSleeping: true,
      sleepStartedAtMs: nowMs,
    };
    this.db.updateSleepState(state, true);
    return state;
  }

  cancelSleep(): SleepLogState {
    const state: SleepLogState = { isSleeping: false, sleepStartedAtMs: null };
    this.db.updateSleepState(state, true);
    return state;
  }

  wakeUpAndLogSleep(
    creditUnused = true,
    nowMs: number = Date.now()
  ): { sleptMinutes: number; creditResult: CreditUnusedResult } {
    const current = this.db.getSleepState();
    if (!current.isSleeping || current.sleepStartedAtMs === null) {
      throw new Error('No active sleep session recorded.');
    }

    const sleptMinutes = Math.min(1440, Math.max(1, Math.round((nowMs - current.sleepStartedAtMs) / 60000)));
    this.db.updateSleepState({ isSleeping: false, sleepStartedAtMs: null }, true);

    if (creditUnused) {
      const creditResult = this.logAndCreditNonStudyUnused(
        'sleep',
        sleptMinutes,
        'Logged via Sleep Tracker (shutdown-safe)',
        nowMs
      );
      return { sleptMinutes, creditResult };
    }

    const dateKey = getLocalDateKey(nowMs);
    const existing = this.db.getDailyCategoryUsages(dateKey).find((u) => u.categoryKey === 'sleep');
    this.db.upsertDailyCategoryUsage({
      dateKey,
      categoryKey: 'sleep',
      actualMinutes: sleptMinutes,
      creditedToBankMinutes: existing?.creditedToBankMinutes ?? 0,
    });

    return {
      sleptMinutes,
      creditResult: {
        creditedMinutes: 0,
        newBalanceMinutes: this.db.getTimeBankBalanceMinutes(),
      },
    };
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

    // Include live active session elapsed time in live display totals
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
    const dailyStudyHours = getDailyStudyAllocationMinutes(settings.nonStudyCategories) / 60;
    const streak = computeStreakStats(
      sessions,
      settings.dailyStreakThresholdMinutes,
      Math.round(dailyStudyHours * 7 * 10) / 10,
      nowMs,
      holidayKeys
    );

    const usages = this.db.getDailyCategoryUsages(todayKey);
    const bankBalance = this.db.getTimeBankBalanceMinutes();
    const todayTransferred = this.db.getTodayTransferredToStudyMinutes(todayKey);
    const totalAdditionalStudy = this.db.getTotalAdditionalStudyObtainedMinutes();
    const timeBank = buildDailyTimeBudgetSummary(
      todayKey,
      settings.nonStudyCategories,
      usages,
      bankBalance,
      todayTransferred,
      totalAdditionalStudy
    );

    const cards = this.db.getAllScratchCards();
    const unscratchedCardsCount = cards.filter((c) => !c.scratchedAtMs).length;
    const latestReward = cards.length > 0 ? cards[0] : null;
    const recentBadges = this.db.getEarnedBadges().slice(0, 4);

    // Detect recent gap between last completed session today and now (or current active session start)
    let recentGap: StudyGapSuggestion | null = null;
    const todaySessions = sessions.filter((s) => s.dateKey === todayKey);
    if (todaySessions.length > 0) {
      const latestCompleted = todaySessions[0]; // sorted DESC by startedAtMs
      const gapEndMs =
        activeSession.status !== 'IDLE' && activeSession.startedAtMs !== null
          ? activeSession.startedAtMs
          : nowMs;
      const gapMin = Math.floor((gapEndMs - latestCompleted.endedAtMs) / 60000);
      if (gapMin >= 10 && gapMin <= 240) {
        recentGap = {
          gapMinutes: gapMin,
          fromMs: latestCompleted.endedAtMs,
          toMs: gapEndMs,
        };
      }
    }

    return {
      settings,
      countdown,
      activeSession,
      activeNonStudy: this.getActiveNonStudy(nowMs),
      sleepState: this.getSleepState(),
      holidays,
      recentGap,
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
      timeBank,
      unscratchedCardsCount,
      latestReward,
      recentBadges,
    };
  }
}
