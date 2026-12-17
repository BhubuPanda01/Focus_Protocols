export type ThemeMode = 'obsidian-gold' | 'midnight-indigo' | 'charcoal-lavender';

export type BreakTagKey =
  | 'sleep'
  | 'meals'
  | 'refreshment'
  | 'bathing'
  | 'exercise'
  | 'selfCare'
  | 'other';

export interface BreakTagOption {
  key: BreakTagKey;
  label: string;
}

export interface BreakSegment {
  tagKey: BreakTagKey;
  tagLabel: string;
  minutes: number;
}

export interface BreakLogEntry {
  id: string;
  dateKey: string;
  fromMs: number;
  toMs: number;
  totalGapSeconds: number;
  segments: BreakSegment[];
  createdAtMs: number;
}

export interface AppSettings {
  setupCompleted: boolean;
  examName: string;
  examDateIso: string; // 2027-05-23
  prepStartDateIso: string; // 2026-12-13
  prepDeadlineLocalIso: string; // 2027-05-20T23:59:59
  /** Daily study target in hours out of 24h (default 13 hours) */
  dailyStudyTargetHours: number;
  /** Daily minimum focused study minutes required to qualify a day for the streak */
  dailyStreakThresholdMinutes: number;
  /** Cumulative study hours required per scratch card reward (default 112 = 16 * 7) */
  rewardMilestoneHours: number;
  /** Optional overall target study hours (0 = auto-calculated from dailyStudyTargetHours * campaign days) */
  customTargetStudyHours: number;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  theme: ThemeMode;
}

export type ActiveSessionStatus = 'IDLE' | 'RUNNING' | 'PAUSED';

export interface ActiveSessionState {
  status: ActiveSessionStatus;
  sessionId: string | null;
  startedAtMs: number | null;
  pausedAtMs: number | null;
  totalPausedMs: number;
  lastHeartbeatMs: number | null;
  suspendedAtMs: number | null;
  recoveryReason: 'NONE' | 'CRASH_RECOVERY' | 'SYSTEM_SLEEP';
  note: string;
  /** Live computed elapsed milliseconds (computed from timestamps, never interval counter) */
  elapsedMs: number;
}

export interface StudySession {
  id: string;
  dateKey: string; // YYYY-MM-DD in local time
  startedAtMs: number;
  endedAtMs: number;
  totalPausedMs: number;
  durationMs: number;
  note: string;
  isCorrected: boolean;
  createdAtMs: number;
}

export interface SessionAuditEntry {
  id: string;
  sessionId: string;
  previousStartedAtMs: number;
  previousEndedAtMs: number;
  previousDurationMs: number;
  newStartedAtMs: number;
  newEndedAtMs: number;
  newDurationMs: number;
  reason: string;
  createdAtMs: number;
}

export type RewardCategory =
  | 'Digital Entertainment'
  | 'Creativity'
  | 'Personal Enjoyment'
  | 'Relaxation';

export interface RewardItem {
  id: string;
  title: string;
  category: RewardCategory;
  durationMinutes: number;
  description: string;
  enabled: boolean;
  isCustom: boolean;
}

export interface ScratchCard {
  id: string;
  milestoneNumber: number;
  requiredHours: number;
  unlockedAtMs: number;
  scratchedAtMs: number | null;
  redeemedAtMs: number | null;
  rewardId: string;
  rewardTitle: string;
  rewardCategory: RewardCategory;
  rewardDurationMinutes: number;
  rewardDescription: string;
}

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  conditionLabel: string;
  category: 'STREAK' | 'MILESTONE' | 'SESSION';
  threshold: number;
  icon: string;
}

export interface EarnedBadge {
  badgeId: string;
  name: string;
  description: string;
  conditionLabel: string;
  category: 'STREAK' | 'MILESTONE' | 'SESSION';
  icon: string;
  earnedAtMs: number;
}

export interface ExamCountdownStats {
  nowMs: number;
  deadlineMs: number;
  prepStartMs: number;
  remainingTotalMinutes: number;
  remainingHours: number;
  remainingMinutesPart: number;
  isDeadlinePassed: boolean;
  /** Planned available study hours from now until 20 May 2027 23:59:59 based on dailyStudyTargetHours */
  plannedRemainingStudyHours: number;
  /** Total available preparation hours from 13 Dec 2026 to 20 May 2027 23:59:59 */
  totalCampaignCalendarHours: number;
  /** Total target study hours */
  targetStudyHours: number;
}

export interface HolidayEntry {
  dateKey: string; // YYYY-MM-DD
  reason: string;
  createdAtMs: number;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  qualifyingDaysCount: number;
  todayQualifies: boolean;
  todayIsHoliday: boolean;
  todayStudyMinutes: number;
  dailyThresholdMinutes: number;
  weeklyStudyHours: number;
  weeklyGoalHours: number;
  recentDays: Array<{
    dateKey: string;
    studyMinutes: number;
    qualifies: boolean;
    isHoliday: boolean;
  }>;
}

export interface StudyGapSuggestion {
  gapSeconds: number;
  gapMinutes: number;
  fromMs: number;
  toMs: number;
}

export interface PersonalRecordStats {
  previousBestDayMs: number;
  previousBestDateKey: string | null;
  isRecordBrokenToday: boolean;
}

export interface DashboardSnapshot {
  settings: AppSettings;
  countdown: ExamCountdownStats;
  activeSession: ActiveSessionState;
  holidays: HolidayEntry[];
  recentGap: StudyGapSuggestion | null;
  todayBreaks: BreakLogEntry[];
  todayAwaySeconds: number;
  personalRecord: PersonalRecordStats;
  totalFocusedMs: number;
  todayFocusedMs: number;
  totalCompletedSessions: number;
  nextMilestoneNumber: number;
  milestoneHoursTarget: number;
  currentCycleHours: number;
  hoursRemainingToNextReward: number;
  milestoneProgressPercent: number;
  overallProgressPercent: number;
  totalStudyHoursRemaining: number;
  streak: StreakStats;
  unscratchedCardsCount: number;
  latestReward: ScratchCard | null;
  recentBadges: EarnedBadge[];
}

export interface ClockOutResult {
  session: StudySession;
  newlyUnlockedCards: ScratchCard[];
  newlyEarnedBadges: EarnedBadge[];
}
