import { AppSettings, ExamCountdownStats, NonStudyCategoryKey, TimeBudgetCategory } from '../shared/types';

export const DEFAULT_NON_STUDY_CATEGORIES: TimeBudgetCategory[] = [
  {
    key: 'sleep',
    label: 'Sleep',
    allocatedMinutes: 7 * 60,
    recommendedMinMinutes: 6 * 60,
    rolloverEligible: true,
    isEssentialHealth: true,
  },
  {
    key: 'refreshment',
    label: 'Brushing & Morning Refreshment',
    allocatedMinutes: 60,
    recommendedMinMinutes: 20,
    rolloverEligible: true,
    isEssentialHealth: false,
  },
  {
    key: 'bathing',
    label: 'Bathing & Personal Hygiene',
    allocatedMinutes: 45,
    recommendedMinMinutes: 20,
    rolloverEligible: true,
    isEssentialHealth: false,
  },
  {
    key: 'meals',
    label: 'Meals & Hydration',
    allocatedMinutes: 105,
    recommendedMinMinutes: 45,
    rolloverEligible: true,
    isEssentialHealth: true,
  },
  {
    key: 'exercise',
    label: 'Exercise & Walking',
    allocatedMinutes: 60,
    recommendedMinMinutes: 20,
    rolloverEligible: true,
    isEssentialHealth: true,
  },
  {
    key: 'selfCare',
    label: 'Self-Care & Decompression',
    allocatedMinutes: 45,
    recommendedMinMinutes: 0,
    rolloverEligible: true,
    isEssentialHealth: false,
  },
  {
    key: 'other',
    label: 'Other Essential Personal Activities',
    allocatedMinutes: 45,
    recommendedMinMinutes: 0,
    rolloverEligible: true,
    isEssentialHealth: false,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  setupCompleted: false,
  examName: 'UPSC CSE 2027',
  examDateIso: '2027-05-23',
  prepStartDateIso: '2026-12-13',
  prepDeadlineLocalIso: '2027-05-20T23:59:59',
  dailyStreakThresholdMinutes: 120, // 2 hours default minimum qualifying study
  rewardMilestoneHours: 112, // 16 * 7 = 112 hours
  customTargetStudyHours: 0, // 0 = auto-computed from daily allocation * campaign days
  nonStudyCategories: DEFAULT_NON_STUDY_CATEGORIES,
  notificationsEnabled: true,
  soundEnabled: true,
  theme: 'dark',
};

/**
 * Formats a timestamp into local YYYY-MM-DD.
 */
export function getLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a local ISO-like string (YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss) into local epoch ms.
 */
export function parseLocalDateTimeMs(localIso: string): number {
  const [datePart, timePart = '00:00:00'] = localIso.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh = 0, mm = 0, ss = 0] = timePart.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh, mm, ss, 0).getTime();
}

export function getDailyStudyAllocationMinutes(categories: TimeBudgetCategory[]): number {
  const nonStudy = categories.reduce((sum, c) => sum + Math.max(0, c.allocatedMinutes), 0);
  return Math.max(0, 1440 - nonStudy);
}

export function computeExamCountdown(
  settings: AppSettings,
  nowMs: number = Date.now()
): ExamCountdownStats {
  const deadlineMs = parseLocalDateTimeMs(settings.prepDeadlineLocalIso);
  const prepStartMs = parseLocalDateTimeMs(`${settings.prepStartDateIso}T00:00:00`);

  const diffMs = Math.max(0, deadlineMs - nowMs);
  const remainingTotalMinutes = Math.floor(diffMs / 60000);
  const remainingHours = Math.floor(remainingTotalMinutes / 60);
  const remainingMinutesPart = remainingTotalMinutes % 60;

  const totalCampaignMs = Math.max(1, deadlineMs - prepStartMs);
  const totalCampaignCalendarHours = Math.round((totalCampaignMs / 3600000) * 10) / 10;

  const dailyStudyMinutes = getDailyStudyAllocationMinutes(settings.nonStudyCategories);
  const dailyStudyFraction = dailyStudyMinutes / 1440;

  const plannedRemainingStudyHours = Math.round((diffMs / 3600000) * dailyStudyFraction * 10) / 10;

  const autoTargetStudyHours = Math.round((totalCampaignMs / 3600000) * dailyStudyFraction);
  const targetStudyHours =
    settings.customTargetStudyHours > 0 ? settings.customTargetStudyHours : Math.max(1, autoTargetStudyHours);

  return {
    nowMs,
    deadlineMs,
    prepStartMs,
    remainingTotalMinutes,
    remainingHours,
    remainingMinutesPart,
    isDeadlinePassed: nowMs >= deadlineMs,
    plannedRemainingStudyHours,
    totalCampaignCalendarHours,
    targetStudyHours,
  };
}

export function formatHoursAndMinutes(totalMinutes: number): string {
  const clamped = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h.toLocaleString()}h ${String(m).padStart(2, '0')}m`;
}

export function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getCategoryByKey(
  categories: TimeBudgetCategory[],
  key: NonStudyCategoryKey
): TimeBudgetCategory | undefined {
  return categories.find((c) => c.key === key);
}
