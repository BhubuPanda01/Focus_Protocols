import {
  DailyCategoryUsage,
  DailyTimeBudgetSummary,
  NonStudyCategoryKey,
  TimeBudgetCategory,
} from '../shared/types';
import { getDailyStudyAllocationMinutes } from './countdown';

export interface BudgetValidationResult {
  valid: boolean;
  error?: string;
  totalNonStudyMinutes: number;
  dailyStudyMinutes: number;
}

export function validateTimeBudget(categories: TimeBudgetCategory[]): BudgetValidationResult {
  let totalNonStudyMinutes = 0;
  for (const cat of categories) {
    if (!Number.isFinite(cat.allocatedMinutes) || cat.allocatedMinutes < 0) {
      return {
        valid: false,
        error: `${cat.label} cannot be negative.`,
        totalNonStudyMinutes: 0,
        dailyStudyMinutes: 0,
      };
    }
    totalNonStudyMinutes += Math.round(cat.allocatedMinutes);
  }

  if (totalNonStudyMinutes > 1440) {
    return {
      valid: false,
      error: `Total non-study allocation (${totalNonStudyMinutes}m) exceeds 24 hours (1440m).`,
      totalNonStudyMinutes,
      dailyStudyMinutes: 0,
    };
  }

  const dailyStudyMinutes = 1440 - totalNonStudyMinutes;
  if (dailyStudyMinutes < 60) {
    return {
      valid: false,
      error: 'Daily study allocation must be at least 1 hour (60m).',
      totalNonStudyMinutes,
      dailyStudyMinutes,
    };
  }

  return {
    valid: true,
    totalNonStudyMinutes,
    dailyStudyMinutes,
  };
}

export function computeCreditableMinutes(
  category: TimeBudgetCategory,
  actualUsedMinutes: number,
  alreadyCreditedMinutes: number
): {
  valid: boolean;
  error?: string;
  creditableMinutes: number;
  healthWarning?: string;
} {
  if (!category.rolloverEligible) {
    return {
      valid: false,
      error: `${category.label} is not eligible for rollover.`,
      creditableMinutes: 0,
    };
  }
  if (!Number.isFinite(actualUsedMinutes) || actualUsedMinutes < 0) {
    return {
      valid: false,
      error: 'Actual used minutes cannot be negative.',
      creditableMinutes: 0,
    };
  }
  if (actualUsedMinutes > category.allocatedMinutes) {
    return {
      valid: true,
      creditableMinutes: 0,
    };
  }

  const totalUnused = Math.floor(category.allocatedMinutes - actualUsedMinutes);
  const remainingCreditable = Math.max(0, totalUnused - Math.max(0, alreadyCreditedMinutes));

  let healthWarning: string | undefined;
  if (
    category.isEssentialHealth &&
    category.recommendedMinMinutes > 0 &&
    actualUsedMinutes < category.recommendedMinMinutes
  ) {
    const recH = (category.recommendedMinMinutes / 60).toFixed(1).replace(/\.0$/, '');
    healthWarning = `Logged ${category.label.toLowerCase()} is below the recommended ${recH}h healthy minimum. Flexibility is allowed, but sustainable UPSC preparation depends on rest and health.`;
  }

  return {
    valid: true,
    creditableMinutes: remainingCreditable,
    healthWarning,
  };
}

export function buildDailyTimeBudgetSummary(
  dateKey: string,
  categories: TimeBudgetCategory[],
  usages: DailyCategoryUsage[],
  timeBankBalanceMinutes: number,
  todayTransferredToStudyMinutes: number,
  totalAdditionalStudyObtainedMinutes: number
): DailyTimeBudgetSummary {
  const allocatedNonStudyMinutes = categories.reduce((s, c) => s + c.allocatedMinutes, 0);
  const baseAllocatedStudyMinutes = getDailyStudyAllocationMinutes(categories);
  const effectiveStudyAllocationMinutes = Math.min(
    1440,
    baseAllocatedStudyMinutes + Math.max(0, todayTransferredToStudyMinutes)
  );

  const usageMap = new Map<NonStudyCategoryKey, DailyCategoryUsage>();
  for (const u of usages) {
    usageMap.set(u.categoryKey, u);
  }

  const enrichedCategories = categories.map((cat) => {
    const usage = usageMap.get(cat.key);
    const actualLoggedMinutes = usage ? usage.actualMinutes : null;
    const creditedToBankMinutes = usage ? usage.creditedToBankMinutes : 0;
    const remainingEligibleMinutes =
      actualLoggedMinutes !== null
        ? Math.max(0, cat.allocatedMinutes - actualLoggedMinutes - creditedToBankMinutes)
        : Math.max(0, cat.allocatedMinutes - creditedToBankMinutes);

    return {
      ...cat,
      actualLoggedMinutes,
      creditedToBankMinutes,
      remainingEligibleMinutes,
    };
  });

  return {
    dateKey,
    totalDayMinutes: 1440,
    allocatedNonStudyMinutes,
    baseAllocatedStudyMinutes,
    additionalStudyFromBankMinutes: todayTransferredToStudyMinutes,
    effectiveStudyAllocationMinutes,
    timeBankBalanceMinutes,
    totalAdditionalStudyObtainedMinutes,
    categories: enrichedCategories,
  };
}
