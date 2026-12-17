import {
  computeExamCountdown,
  DEFAULT_SETTINGS,
  getLocalDateKey,
} from '../engines/countdown';
import { computeEarnedMilestonesCount, DEFAULT_REWARDS, selectNextReward } from '../engines/rewards';
import { computeStreakStats, evaluateNewlyEarnedBadges } from '../engines/streaksAndBadges';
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
import { MissionAPI } from '../types/electron';

const STORAGE_KEY = 'mission_23_may_2027_web_state_v2';

interface WebStore {
  settings: AppSettings;
  activeSession: Omit<ActiveSessionState, 'elapsedMs'>;
  holidays: HolidayEntry[];
  breakLogs: BreakLogEntry[];
  sessions: StudySession[];
  auditLog: SessionAuditEntry[];
  rewards: RewardItem[];
  scratchCards: ScratchCard[];
  earnedBadges: EarnedBadge[];
}

function defaultStore(): WebStore {
  return {
    settings: { ...DEFAULT_SETTINGS },
    activeSession: {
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
    holidays: [],
    breakLogs: [],
    sessions: [],
    auditLog: [],
    rewards: DEFAULT_REWARDS.map((r) => ({ ...r })),
    scratchCards: [],
    earnedBadges: [],
  };
}

function loadStore(): WebStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultStore();
    const parsed = JSON.parse(raw) as Partial<WebStore>;
    const def = defaultStore();
    return {
      ...def,
      ...parsed,
      settings: {
        ...def.settings,
        ...(parsed.settings || {}),
      },
      activeSession: {
        ...def.activeSession,
        ...(parsed.activeSession || {}),
      },
    };
  } catch {
    return defaultStore();
  }
}

function saveStore(store: WebStore): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function downloadBlob(filename: string, content: string | BlobPart, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function createWebMissionApi(): MissionAPI {
  const listeners = new Set<(snap: DashboardSnapshot) => void>();

  const computeActive = (store: WebStore, nowMs = Date.now()): ActiveSessionState => {
    const raw = store.activeSession;
    let elapsedMs = 0;
    if (raw.status === 'RUNNING' && raw.startedAtMs !== null) {
      elapsedMs = Math.max(0, nowMs - raw.startedAtMs - raw.totalPausedMs);
    } else if (raw.status === 'PAUSED' && raw.startedAtMs !== null && raw.pausedAtMs !== null) {
      elapsedMs = Math.max(0, raw.pausedAtMs - raw.startedAtMs - raw.totalPausedMs);
    }
    return { ...raw, elapsedMs };
  };

  const evaluateMilestonesAndBadges = (store: WebStore, nowMs: number) => {
    const totalFocusedMs = store.sessions.reduce((s, x) => s + x.durationMs, 0);
    const totalFocusedHours = totalFocusedMs / 3600000;

    const earnedMilestones = computeEarnedMilestonesCount(
      totalFocusedMs,
      store.settings.rewardMilestoneHours
    );
    const existingMilestones = new Set(store.scratchCards.map((c) => c.milestoneNumber));
    const newlyUnlockedCards: ScratchCard[] = [];

    for (let m = 1; m <= earnedMilestones; m++) {
      if (!existingMilestones.has(m)) {
        const chosen = selectNextReward(store.rewards, store.scratchCards);
        const card: ScratchCard = {
          id: `card-${m}-${nowMs}`,
          milestoneNumber: m,
          requiredHours: m * store.settings.rewardMilestoneHours,
          unlockedAtMs: nowMs,
          scratchedAtMs: null,
          redeemedAtMs: null,
          rewardId: chosen.id,
          rewardTitle: chosen.title,
          rewardCategory: chosen.category,
          rewardDurationMinutes: chosen.durationMinutes,
          rewardDescription: chosen.description,
        };
        store.scratchCards.unshift(card);
        newlyUnlockedCards.push(card);
      }
    }

    const dailyStudyHours = Math.max(1, Math.min(24, store.settings.dailyStudyTargetHours || 13));
    const holidayKeys = new Set((store.holidays || []).map((h) => h.dateKey));
    const streak = computeStreakStats(
      store.sessions,
      store.settings.dailyStreakThresholdMinutes,
      Math.round(dailyStudyHours * 7 * 10) / 10,
      nowMs,
      holidayKeys
    );
    const existingBadgeIds = new Set(store.earnedBadges.map((b) => b.badgeId));
    const newlyEarnedBadges = evaluateNewlyEarnedBadges(
      existingBadgeIds,
      streak,
      totalFocusedHours,
      store.sessions.length,
      nowMs
    );
    for (const b of newlyEarnedBadges) {
      store.earnedBadges.unshift(b);
    }
    return { newlyUnlockedCards, newlyEarnedBadges };
  };

  const buildSnapshot = (nowMs = Date.now()): DashboardSnapshot => {
    const store = loadStore();
    const countdown = computeExamCountdown(store.settings, nowMs);
    const activeSession = computeActive(store, nowMs);
    const todayKey = getLocalDateKey(nowMs);

    const committedTotalMs = store.sessions.reduce((s, x) => s + x.durationMs, 0);
    const committedTodayMs = store.sessions
      .filter((x) => x.dateKey === todayKey)
      .reduce((s, x) => s + x.durationMs, 0);

    const totalFocusedMs = committedTotalMs + activeSession.elapsedMs;
    const todayFocusedMs = committedTodayMs + activeSession.elapsedMs;
    const totalFocusedHours = totalFocusedMs / 3600000;

    const milestoneHours = Math.max(1, store.settings.rewardMilestoneHours);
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

    const dailyStudyHours = Math.max(1, Math.min(24, store.settings.dailyStudyTargetHours || 13));
    const holidayKeys = new Set((store.holidays || []).map((h) => h.dateKey));
    const streak = computeStreakStats(
      store.sessions,
      store.settings.dailyStreakThresholdMinutes,
      Math.round(dailyStudyHours * 7 * 10) / 10,
      nowMs,
      holidayKeys
    );

    let recentGap: StudyGapSuggestion | null = null;
    if (store.sessions.length > 0) {
      const latestCompleted = store.sessions[0];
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

    const unscratchedCardsCount = store.scratchCards.filter((c) => !c.scratchedAtMs).length;
    const todayBreaks = (store.breakLogs || []).filter((b) => b.dateKey === todayKey);
    const todayAwaySeconds = todayBreaks.reduce((sum, b) => sum + b.totalGapSeconds, 0);

    const pastDailyTotals = new Map<string, number>();
    for (const s of store.sessions) {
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
      settings: store.settings,
      countdown,
      activeSession,
      holidays: store.holidays || [],
      recentGap,
      todayBreaks,
      todayAwaySeconds,
      personalRecord,
      totalFocusedMs,
      todayFocusedMs,
      totalCompletedSessions: store.sessions.length,
      nextMilestoneNumber,
      milestoneHoursTarget: milestoneHours,
      currentCycleHours,
      hoursRemainingToNextReward,
      milestoneProgressPercent,
      overallProgressPercent,
      totalStudyHoursRemaining,
      streak,
      unscratchedCardsCount,
      latestReward: store.scratchCards[0] ?? null,
      recentBadges: store.earnedBadges.slice(0, 4),
    };
  };

  const notify = () => {
    const snap = buildSnapshot();
    listeners.forEach((cb) => cb(snap));
  };

  return {
    getSnapshot: async () => buildSnapshot(),

    clockIn: async (note = '') => {
      const store = loadStore();
      if (store.activeSession.status !== 'IDLE') {
        throw new Error('A study session is already active.');
      }
      const nowMs = Date.now();
      store.activeSession = {
        status: 'RUNNING',
        sessionId: `ses-${nowMs}-${Math.random().toString(36).slice(2, 8)}`,
        startedAtMs: nowMs,
        pausedAtMs: null,
        totalPausedMs: 0,
        lastHeartbeatMs: nowMs,
        suspendedAtMs: null,
        recoveryReason: 'NONE',
        note: note.trim(),
      };
      saveStore(store);
      notify();
      return computeActive(store, nowMs);
    },

    pauseSession: async () => {
      const store = loadStore();
      if (store.activeSession.status !== 'RUNNING') throw new Error('No running session.');
      const nowMs = Date.now();
      store.activeSession = {
        ...store.activeSession,
        status: 'PAUSED',
        pausedAtMs: nowMs,
        lastHeartbeatMs: nowMs,
      };
      saveStore(store);
      notify();
      return computeActive(store, nowMs);
    },

    resumeSession: async () => {
      const store = loadStore();
      if (store.activeSession.status !== 'PAUSED' || store.activeSession.pausedAtMs === null) {
        throw new Error('No paused session.');
      }
      const nowMs = Date.now();
      const extraPause = Math.max(0, nowMs - store.activeSession.pausedAtMs);
      store.activeSession = {
        ...store.activeSession,
        status: 'RUNNING',
        pausedAtMs: null,
        totalPausedMs: store.activeSession.totalPausedMs + extraPause,
        lastHeartbeatMs: nowMs,
        recoveryReason: 'NONE',
      };
      saveStore(store);
      notify();
      return computeActive(store, nowMs);
    },

    clockOut: async (): Promise<ClockOutResult> => {
      const store = loadStore();
      const cur = store.activeSession;
      if (cur.status === 'IDLE' || cur.startedAtMs === null || !cur.sessionId) {
        throw new Error('No active session.');
      }
      const nowMs = Date.now();
      let totalPaused = cur.totalPausedMs;
      if (cur.status === 'PAUSED' && cur.pausedAtMs !== null) {
        totalPaused += Math.max(0, nowMs - cur.pausedAtMs);
      }
      const durationMs = Math.max(0, nowMs - cur.startedAtMs - totalPaused);
      const session: StudySession = {
        id: cur.sessionId,
        dateKey: getLocalDateKey(cur.startedAtMs),
        startedAtMs: cur.startedAtMs,
        endedAtMs: nowMs,
        totalPausedMs: totalPaused,
        durationMs,
        note: cur.note,
        isCorrected: false,
        createdAtMs: nowMs,
      };
      store.sessions.unshift(session);
      store.activeSession = defaultStore().activeSession;
      const { newlyUnlockedCards, newlyEarnedBadges } = evaluateMilestonesAndBadges(store, nowMs);
      saveStore(store);
      notify();
      return { session, newlyUnlockedCards, newlyEarnedBadges };
    },

    updateActiveNote: async (note: string) => {
      const store = loadStore();
      store.activeSession.note = note.trim();
      saveStore(store);
      notify();
      return computeActive(store);
    },

    dismissRecoveryBanner: async () => {
      const store = loadStore();
      store.activeSession.recoveryReason = 'NONE';
      saveStore(store);
      notify();
      return computeActive(store);
    },

    saveSettings: async (settings: AppSettings) => {
      const store = loadStore();
      store.settings = {
        ...settings,
        dailyStudyTargetHours: Math.max(1, Math.min(24, Number(settings.dailyStudyTargetHours) || 13)),
      };
      saveStore(store);
      notify();
      return store.settings;
    },

    saveBreakLog: async (fromMs: number, toMs: number, segments: BreakSegment[]) => {
      const clean = segments.filter((s) => s.minutes > 0);
      if (clean.length === 0) throw new Error('Add at least one break segment.');
      const store = loadStore();
      const nowMs = Date.now();
      const entry: BreakLogEntry = {
        id: `brk-${nowMs}`,
        dateKey: getLocalDateKey(toMs),
        fromMs,
        toMs,
        totalGapSeconds: Math.max(1, Math.round((toMs - fromMs) / 1000)),
        segments: clean,
        createdAtMs: nowMs,
      };
      store.breakLogs = [entry, ...(store.breakLogs || [])];
      saveStore(store);
      notify();
      return entry;
    },

    getBreakLogs: async (limit = 200) => (loadStore().breakLogs || []).slice(0, limit),

    getSessions: async () => loadStore().sessions,

    correctSession: async (sessionId, newStart, newEnd, newPaused, reason) => {
      if (newEnd < newStart) throw new Error('Clock-out cannot be earlier than clock-in.');
      if (!reason.trim()) throw new Error('Audit reason is required.');
      const store = loadStore();
      const target = store.sessions.find((s) => s.id === sessionId);
      if (!target) throw new Error('Session not found.');
      const nowMs = Date.now();
      const newDuration = Math.max(0, newEnd - newStart - Math.max(0, newPaused));
      store.auditLog.unshift({
        id: `aud-${nowMs}`,
        sessionId,
        previousStartedAtMs: target.startedAtMs,
        previousEndedAtMs: target.endedAtMs,
        previousDurationMs: target.durationMs,
        newStartedAtMs: newStart,
        newEndedAtMs: newEnd,
        newDurationMs: newDuration,
        reason: reason.trim(),
        createdAtMs: nowMs,
      });
      target.dateKey = getLocalDateKey(newStart);
      target.startedAtMs = newStart;
      target.endedAtMs = newEnd;
      target.totalPausedMs = newPaused;
      target.durationMs = newDuration;
      target.isCorrected = true;
      evaluateMilestonesAndBadges(store, nowMs);
      saveStore(store);
      notify();
      return target;
    },

    getAuditLog: async () => loadStore().auditLog,
    getRewards: async () => loadStore().rewards,

    saveReward: async (reward: RewardItem) => {
      const store = loadStore();
      const idx = store.rewards.findIndex((r) => r.id === reward.id);
      if (idx >= 0) store.rewards[idx] = reward;
      else store.rewards.unshift(reward);
      saveStore(store);
      return reward;
    },

    deleteCustomReward: async (id: string) => {
      const store = loadStore();
      store.rewards = store.rewards.filter((r) => !(r.id === id && r.isCustom));
      saveStore(store);
    },

    getScratchCards: async () => loadStore().scratchCards,

    scratchCard: async (cardId: string) => {
      const store = loadStore();
      const card = store.scratchCards.find((c) => c.id === cardId);
      if (!card) return null;
      if (!card.scratchedAtMs) card.scratchedAtMs = Date.now();
      saveStore(store);
      notify();
      return card;
    },

    redeemCard: async (cardId: string) => {
      const store = loadStore();
      const card = store.scratchCards.find((c) => c.id === cardId);
      if (!card) return null;
      if (!card.scratchedAtMs) throw new Error('Scratch the card before redeeming.');
      if (!card.redeemedAtMs) card.redeemedAtMs = Date.now();
      saveStore(store);
      notify();
      return card;
    },

    getEarnedBadges: async () => loadStore().earnedBadges,

    applyHolidayRange: async (startDateKey, endDateKey, reason) => {
      if (!startDateKey || !endDateKey || endDateKey < startDateKey) {
        throw new Error('Invalid holiday date range.');
      }
      const store = loadStore();
      const [sy, sm, sd] = startDateKey.split('-').map(Number);
      const [ey, em, ed] = endDateKey.split('-').map(Number);
      const diffDays =
        Math.round(
          (new Date(ey, (em || 1) - 1, ed || 1).getTime() -
            new Date(sy, (sm || 1) - 1, sd || 1).getTime()) /
            86400000
        ) + 1;
      const nowMs = Date.now();
      const cleanReason = reason.trim() || 'Planned Holiday / Leave';
      const created: HolidayEntry[] = [];
      for (let i = 0; i < Math.min(60, diffDays); i++) {
        const key = getLocalDateKey(new Date(sy, (sm || 1) - 1, (sd || 1) + i).getTime());
        const entry: HolidayEntry = { dateKey: key, reason: cleanReason, createdAtMs: nowMs };
        store.holidays = [entry, ...(store.holidays || []).filter((h) => h.dateKey !== key)];
        created.push(entry);
      }
      saveStore(store);
      notify();
      return created;
    },

    removeHoliday: async (dateKey) => {
      const store = loadStore();
      store.holidays = (store.holidays || []).filter((h) => h.dateKey !== dateKey);
      saveStore(store);
      notify();
    },

    resetAllData: async () => {
      localStorage.removeItem(STORAGE_KEY);
      notify();
    },

    exportBackup: async () => {
      const data = JSON.stringify(loadStore(), null, 2);
      downloadBlob(
        `mission-2027-backup-${new Date().toISOString().slice(0, 10)}.json`,
        data,
        'application/json'
      );
      return { canceled: false, filePath: 'Downloaded JSON backup' };
    },

    importBackup: async () => ({ canceled: true }),

    exportHistoryCsv: async () => {
      const sessions = loadStore().sessions;
      const header = 'ID,Date,ClockIn,ClockOut,PausedMinutes,FocusedMinutes,Corrected,Note\n';
      const rows = sessions
        .map(
          (s) =>
            `${s.id},${s.dateKey},${new Date(s.startedAtMs).toISOString()},${new Date(s.endedAtMs).toISOString()},${Math.round(s.totalPausedMs / 60000)},${Math.round(s.durationMs / 60000)},${s.isCorrected},"${(s.note || '').replace(/"/g, '""')}"`
        )
        .join('\n');
      downloadBlob(
        `upsc-study-history-${new Date().toISOString().slice(0, 10)}.csv`,
        header + rows,
        'text/csv'
      );
      return { canceled: false, filePath: 'Downloaded CSV' };
    },

    minimizeToTray: async () => {},
    quitApp: async () => {},

    onStateChanged: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}
