export type ThemeMode = 'dark' | 'midnight' | 'light';

export type NonStudyCategoryKey =
  | 'sleep'
  | 'refreshment'
  | 'bathing'
  | 'meals'
  | 'exercise'
  | 'selfCare'
  | 'other';

export interface TimeBudgetCategory {
  key: NonStudyCategoryKey;
  label: string;
  allocatedMinutes: number;
  /** Minimum recommended minutes (e.g., 360 for sleep) to discourage unhealthy sacrifice */
  recommendedMinMinutes: number;
  /** Whether unused minutes can be rolled over to the Flexible Time Bank */
  rolloverEligible: boolean;
  isEssentialHealth: boolean;
}

export interface AppSettings {
  setupCompleted: boolean;
  examName: string;
  examDateIso: string; // 2027-05-23
  prepStartDateIso: string; // 2026-12-13
  prepDeadlineLocalIso: string; // 2027-05-20T23:59:59
  /** Daily minimum focused study minutes required to qualify a day for the streak */
  dailyStreakThresholdMinutes: number;
  /** Cumulative study hours required per scratch card reward (default 112 = 16 * 7) */
  rewardMilestoneHours: number;
  /** Optional overall target study hours (0 = auto-calculated from daily study allocation * remaining days) */
  customTargetStudyHours: number;
  nonStudyCategories: TimeBudgetCategory[];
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

export type TimeBankTransactionType = 'CREDIT_FROM_NON_STUDY' | 'TRANSFER_TO_STUDY';

export interface TimeBankTransaction {
  id: string;
  dateKey: string;
  type: TimeBankTransactionType;
  categoryKey: NonStudyCategoryKey | null;
  categoryLabel: string;
  minutes: number;
  balanceAfterMinutes: number;
  note: string;
  createdAtMs: number;
}

export interface DailyCategoryUsage {
  dateKey: string;
  categoryKey: NonStudyCategoryKey;
  actualMinutes: number;
  creditedToBankMinutes: number;
}

export interface DailyTimeBudgetSummary {
  dateKey: string;
  totalDayMinutes: number; // 1440
  allocatedNonStudyMinutes: number;
  baseAllocatedStudyMinutes: number;
  additionalStudyFromBankMinutes: number;
  effectiveStudyAllocationMinutes: number;
  timeBankBalanceMinutes: number;
  totalAdditionalStudyObtainedMinutes: number;
  categories: Array<
    TimeBudgetCategory & {
      actualLoggedMinutes: number | null;
      creditedToBankMinutes: number;
      remainingEligibleMinutes: number;
    }
  >;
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
  /** Planned available study hours from now until 20 May 2027 23:59:59 based on daily study allocation */
  plannedRemainingStudyHours: number;
  /** Total available preparation hours from 13 Dec 2026 to 20 May 2027 23:59:59 */
  totalCampaignCalendarHours: number;
  /** Total target study hours (either customTargetStudyHours or dailyStudyHours * campaignDays) */
  targetStudyHours: number;
}

export interface HolidayEntry {
  dateKey: string; // YYYY-MM-DD
  reason: string;
  createdAtMs: number;
}

export interface ActiveNonStudyState {
  status: 'IDLE' | 'RUNNING';
  categoryKey: NonStudyCategoryKey | null;
  categoryLabel: string;
  startedAtMs: number | null;
  note: string;
  elapsedMs: number;
}

export interface SleepLogState {
  isSleeping: boolean;
  sleepStartedAtMs: number | null;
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
  gapMinutes: number;
  fromMs: number;
  toMs: number;
}

export interface DashboardSnapshot {
  settings: AppSettings;
  countdown: ExamCountdownStats;
  activeSession: ActiveSessionState;
  activeNonStudy: ActiveNonStudyState;
  sleepState: SleepLogState;
  holidays: HolidayEntry[];
  recentGap: StudyGapSuggestion | null;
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
  timeBank: DailyTimeBudgetSummary;
  unscratchedCardsCount: number;
  latestReward: ScratchCard | null;
  recentBadges: EarnedBadge[];
}

export interface ClockOutResult {
  session: StudySession;
  newlyUnlockedCards: ScratchCard[];
  newlyEarnedBadges: EarnedBadge[];
}

export interface CreditUnusedResult {
  creditedMinutes: number;
  newBalanceMinutes: number;
  healthWarning?: string;
}
