import { BadgeDefinition, EarnedBadge, StreakStats, StudySession } from '../shared/types';
import { getLocalDateKey } from './countdown';

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  // Weekly & Streak Badges
  {
    id: 'streak-7',
    name: 'First Discipline Badge',
    description: 'Completed 7 consecutive qualifying study days.',
    conditionLabel: '7-day study streak',
    category: 'STREAK',
    threshold: 7,
    icon: 'Flame',
  },
  {
    id: 'streak-14',
    name: 'Consistency Champion',
    description: 'Maintained daily qualifying focus for 2 full weeks.',
    conditionLabel: '14-day study streak',
    category: 'STREAK',
    threshold: 14,
    icon: 'Award',
  },
  {
    id: 'streak-21',
    name: 'Unstoppable Learner',
    description: 'Forged a 21-day habit of uninterrupted daily discipline.',
    conditionLabel: '21-day study streak',
    category: 'STREAK',
    threshold: 21,
    icon: 'Zap',
  },
  {
    id: 'streak-30',
    name: 'Iron Discipline',
    description: '30 consecutive qualifying days—unshakeable daily execution.',
    conditionLabel: '30-day study streak',
    category: 'STREAK',
    threshold: 30,
    icon: 'Shield',
  },
  {
    id: 'streak-60',
    name: 'Relentless Aspirant',
    description: '60 days of relentless UPSC preparation consistency.',
    conditionLabel: '60-day study streak',
    category: 'STREAK',
    threshold: 60,
    icon: 'Compass',
  },
  {
    id: 'streak-100',
    name: 'Mission Mode',
    description: '100 consecutive qualifying days toward 23 May 2027.',
    conditionLabel: '100-day study streak',
    category: 'STREAK',
    threshold: 100,
    icon: 'Crown',
  },

  // Lifetime Cumulative Hour Milestones
  {
    id: 'hours-10',
    name: 'Ignition',
    description: 'Accumulated your first 10 hours of focused study.',
    conditionLabel: '10 cumulative study hours',
    category: 'MILESTONE',
    threshold: 10,
    icon: 'Sparkles',
  },
  {
    id: 'hours-50',
    name: 'Momentum Builder',
    description: 'Crossed 50 cumulative hours of deep preparation.',
    conditionLabel: '50 cumulative study hours',
    category: 'MILESTONE',
    threshold: 50,
    icon: 'TrendingUp',
  },
  {
    id: 'hours-112',
    name: 'First 112-Hour Vault',
    description: 'Completed your first 112-hour reward cycle.',
    conditionLabel: '112 cumulative study hours',
    category: 'MILESTONE',
    threshold: 112,
    icon: 'Trophy',
  },
  {
    id: 'hours-224',
    name: 'Double Cycle Scholar',
    description: 'Completed 224 cumulative hours of focused study.',
    conditionLabel: '224 cumulative study hours',
    category: 'MILESTONE',
    threshold: 224,
    icon: 'Medal',
  },
  {
    id: 'hours-500',
    name: 'Half-Millennium Focus',
    description: 'Reached 500 cumulative hours of disciplined preparation.',
    conditionLabel: '500 cumulative study hours',
    category: 'MILESTONE',
    threshold: 500,
    icon: 'Star',
  },
  {
    id: 'hours-1000',
    name: 'Grandmaster Aspirant',
    description: 'Achieved 1,000 cumulative hours on the road to UPSC CSE 2027.',
    conditionLabel: '1,000 cumulative study hours',
    category: 'MILESTONE',
    threshold: 1000,
    icon: 'Gem',
  },

  // Session Count Badges
  {
    id: 'sessions-1',
    name: 'Day One',
    description: 'Clocked in and completed your very first study session.',
    conditionLabel: '1 completed session',
    category: 'SESSION',
    threshold: 1,
    icon: 'PlayCircle',
  },
  {
    id: 'sessions-25',
    name: 'Steady Rhythm',
    description: 'Completed 25 focused study sessions.',
    conditionLabel: '25 completed sessions',
    category: 'SESSION',
    threshold: 25,
    icon: 'Layers',
  },
  {
    id: 'sessions-100',
    name: 'Centurion of Focus',
    description: 'Completed 100 focused study sessions.',
    conditionLabel: '100 completed sessions',
    category: 'SESSION',
    threshold: 100,
    icon: 'Target',
  },
];

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return getLocalDateKey(dt.getTime());
}

function areAllGapDaysHolidays(
  prevKey: string,
  nextKey: string,
  holidayKeys: Set<string>
): boolean {
  let cursor = addDaysToDateKey(prevKey, 1);
  let safety = 0;
  while (cursor < nextKey && safety < 1000) {
    if (!holidayKeys.has(cursor)) {
      return false;
    }
    cursor = addDaysToDateKey(cursor, 1);
    safety++;
  }
  return cursor === nextKey;
}

export function computeStreakStats(
  sessions: StudySession[],
  dailyThresholdMinutes: number,
  weeklyGoalHours: number,
  nowMs: number = Date.now(),
  holidayKeys: Set<string> = new Set()
): StreakStats {
  const safeThreshold = Math.max(1, dailyThresholdMinutes);
  const dailyMsMap = new Map<string, number>();

  for (const s of sessions) {
    dailyMsMap.set(s.dateKey, (dailyMsMap.get(s.dateKey) || 0) + s.durationMs);
  }

  const todayKey = getLocalDateKey(nowMs);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);

  const qualifyingKeys = new Set<string>();
  for (const [key, ms] of dailyMsMap.entries()) {
    if (ms / 60000 >= safeThreshold) {
      qualifyingKeys.add(key);
    }
  }

  // Compute current streak: walk backwards from today (or yesterday if today is ongoing/holiday).
  // Qualifying days increment streak; holiday days preserve streak without incrementing or breaking.
  let currentStreak = 0;
  let cursor: string | null =
    qualifyingKeys.has(todayKey) || holidayKeys.has(todayKey)
      ? todayKey
      : qualifyingKeys.has(yesterdayKey) || holidayKeys.has(yesterdayKey)
        ? yesterdayKey
        : null;

  let safety = 0;
  while (cursor && safety < 2000) {
    if (qualifyingKeys.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysToDateKey(cursor, -1);
    } else if (holidayKeys.has(cursor)) {
      cursor = addDaysToDateKey(cursor, -1);
    } else {
      break;
    }
    safety++;
  }

  // Compute longest streak across all recorded qualifying days, bridging over holidays
  const sortedQualifying = Array.from(qualifyingKeys).sort();
  let longestStreak = 0;
  let running = 0;
  let prevKey: string | null = null;
  for (const key of sortedQualifying) {
    if (prevKey && areAllGapDaysHolidays(prevKey, key, holidayKeys)) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) {
      longestStreak = running;
    }
    prevKey = key;
  }

  // Recent 14 days for UI discipline strip
  const recentDays: Array<{
    dateKey: string;
    studyMinutes: number;
    qualifies: boolean;
    isHoliday: boolean;
  }> = [];
  let weeklyMs = 0;
  for (let i = 13; i >= 0; i--) {
    const k = addDaysToDateKey(todayKey, -i);
    const ms = dailyMsMap.get(k) || 0;
    const studyMinutes = Math.floor(ms / 60000);
    if (i < 7) {
      weeklyMs += ms;
    }
    recentDays.push({
      dateKey: k,
      studyMinutes,
      qualifies: studyMinutes >= safeThreshold,
      isHoliday: holidayKeys.has(k),
    });
  }

  const todayStudyMinutes = Math.floor((dailyMsMap.get(todayKey) || 0) / 60000);

  return {
    currentStreak,
    longestStreak,
    qualifyingDaysCount: qualifyingKeys.size,
    todayQualifies: todayStudyMinutes >= safeThreshold,
    todayIsHoliday: holidayKeys.has(todayKey),
    todayStudyMinutes,
    dailyThresholdMinutes: safeThreshold,
    weeklyStudyHours: Math.round((weeklyMs / 3600000) * 10) / 10,
    weeklyGoalHours,
    recentDays,
  };
}

export function evaluateNewlyEarnedBadges(
  existingBadgeIds: Set<string>,
  streak: StreakStats,
  totalFocusedHours: number,
  totalSessionsCount: number,
  nowMs: number = Date.now()
): EarnedBadge[] {
  const newlyEarned: EarnedBadge[] = [];
  const effectiveStreak = Math.max(streak.currentStreak, streak.longestStreak);

  for (const def of BADGE_DEFINITIONS) {
    if (existingBadgeIds.has(def.id)) continue;

    let unlocked = false;
    if (def.category === 'STREAK') {
      unlocked = effectiveStreak >= def.threshold;
    } else if (def.category === 'MILESTONE') {
      unlocked = totalFocusedHours >= def.threshold;
    } else if (def.category === 'SESSION') {
      unlocked = totalSessionsCount >= def.threshold;
    }

    if (unlocked) {
      newlyEarned.push({
        badgeId: def.id,
        name: def.name,
        description: def.description,
        conditionLabel: def.conditionLabel,
        category: def.category,
        icon: def.icon,
        earnedAtMs: nowMs,
      });
    }
  }

  return newlyEarned;
}
