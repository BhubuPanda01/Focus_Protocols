import { AppSettings, BreakTagOption, ExamCountdownStats } from '../shared/types';

export const BREAK_TAG_OPTIONS: BreakTagOption[] = [
  { key: 'sleep', label: 'Sleep / Nap' },
  { key: 'meals', label: 'Meals & Hydration' },
  { key: 'refreshment', label: 'Brushing & Refreshment' },
  { key: 'bathing', label: 'Bathing & Hygiene' },
  { key: 'exercise', label: 'Exercise & Walking' },
  { key: 'selfCare', label: 'Self-Care & Rest' },
  { key: 'other', label: 'Other Essential' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  setupCompleted: false,
  examName: 'UPSC CSE 2027',
  examDateIso: '2027-05-23',
  prepStartDateIso: '2026-12-13',
  prepDeadlineLocalIso: '2027-05-20T23:59:59',
  dailyStudyTargetHours: 13, // 13 hours from 24 hours target
  dailyStreakThresholdMinutes: 120, // 2 hours default minimum qualifying study
  rewardMilestoneHours: 112, // 16 * 7 = 112 hours
  customTargetStudyHours: 0, // 0 = auto-computed from dailyStudyTargetHours * campaign days
  notificationsEnabled: true,
  soundEnabled: true,
  theme: 'obsidian-gold',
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

  const dailyStudyHours = Math.max(1, Math.min(24, settings.dailyStudyTargetHours || 13));
  const dailyStudyFraction = dailyStudyHours / 24;

  const plannedRemainingStudyHours = Math.round((diffMs / 3600000) * dailyStudyFraction * 10) / 10;

  const autoTargetStudyHours = Math.round((totalCampaignMs / 3600000) * dailyStudyFraction);
  const targetStudyHours =
    settings.customTargetStudyHours > 0
      ? settings.customTargetStudyHours
      : Math.max(1, autoTargetStudyHours);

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
