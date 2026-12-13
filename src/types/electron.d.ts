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
  StudySession,
} from '../shared/types';

export interface MissionAPI {
  getSnapshot: () => Promise<DashboardSnapshot>;
  clockIn: (note?: string) => Promise<ActiveSessionState>;
  pauseSession: () => Promise<ActiveSessionState>;
  resumeSession: () => Promise<ActiveSessionState>;
  clockOut: () => Promise<ClockOutResult>;
  updateActiveNote: (note: string) => Promise<ActiveSessionState>;
  dismissRecoveryBanner: () => Promise<ActiveSessionState>;

  saveSettings: (settings: AppSettings) => Promise<AppSettings>;

  saveBreakLog: (
    fromMs: number,
    toMs: number,
    segments: BreakSegment[]
  ) => Promise<BreakLogEntry>;
  getBreakLogs: (limit?: number) => Promise<BreakLogEntry[]>;

  getSessions: () => Promise<StudySession[]>;
  correctSession: (
    sessionId: string,
    newStartedAtMs: number,
    newEndedAtMs: number,
    newTotalPausedMs: number,
    reason: string
  ) => Promise<StudySession>;
  getAuditLog: () => Promise<SessionAuditEntry[]>;

  getRewards: () => Promise<RewardItem[]>;
  saveReward: (reward: RewardItem) => Promise<RewardItem>;
  deleteCustomReward: (id: string) => Promise<void>;

  getScratchCards: () => Promise<ScratchCard[]>;
  scratchCard: (cardId: string) => Promise<ScratchCard | null>;
  redeemCard: (cardId: string) => Promise<ScratchCard | null>;

  getEarnedBadges: () => Promise<EarnedBadge[]>;

  applyHolidayRange: (
    startDateKey: string,
    endDateKey: string,
    reason: string
  ) => Promise<HolidayEntry[]>;
  removeHoliday: (dateKey: string) => Promise<void>;
  resetAllData: () => Promise<void>;

  exportBackup: () => Promise<{ canceled: boolean; filePath?: string }>;
  importBackup: () => Promise<{ canceled: boolean; filePath?: string }>;
  exportHistoryCsv: () => Promise<{ canceled: boolean; filePath?: string }>;

  minimizeToTray: () => Promise<void>;
  quitApp: () => Promise<void>;

  onStateChanged: (callback: (snapshot: DashboardSnapshot) => void) => () => void;
}

declare global {
  interface Window {
    missionAPI: MissionAPI;
  }
}
