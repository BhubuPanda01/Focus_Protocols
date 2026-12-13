import React, { useEffect, useState } from 'react';
import {
  Award,
  Compass,
  Crown,
  Flame,
  Gem,
  Layers,
  Lock,
  Medal,
  PlayCircle,
  Shield,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { BADGE_DEFINITIONS } from '../engines/streaksAndBadges';
import { EarnedBadge, StreakStats } from '../shared/types';
import { formatDecimalHours, formatLocalDateTime } from '../utils/format';

interface BadgesViewProps {
  streak: StreakStats;
  totalFocusedMs: number;
  totalCompletedSessions: number;
}

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  Flame,
  Award,
  Zap,
  Shield,
  Compass,
  Crown,
  Sparkles,
  TrendingUp,
  Trophy,
  Medal,
  Star,
  Gem,
  PlayCircle,
  Layers,
  Target,
};

export const BadgesView: React.FC<BadgesViewProps> = ({
  streak,
  totalFocusedMs,
  totalCompletedSessions,
}) => {
  const [earned, setEarned] = useState<EarnedBadge[]>([]);

  useEffect(() => {
    window.missionAPI.getEarnedBadges().then(setEarned);
  }, [totalFocusedMs, totalCompletedSessions, streak.currentStreak]);

  const earnedMap = new Map(earned.map((b) => [b.badgeId, b]));

  return (
    <div className="space-y-6">
      {/* Discipline Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="text-xs uppercase tracking-wider text-[#8A94A6]">Current Streak</div>
          <div className="text-2xl font-semibold font-mono text-[#FBBF24] mt-1.5">
            {streak.currentStreak} Days
          </div>
          <div className="text-xs text-[#8A94A6] mt-0.5">
            Threshold: {streak.dailyThresholdMinutes}m / day
          </div>
        </div>

        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="text-xs uppercase tracking-wider text-[#8A94A6]">Longest Streak</div>
          <div className="text-2xl font-semibold font-mono text-white mt-1.5">
            {streak.longestStreak} Days
          </div>
          <div className="text-xs text-[#8A94A6] mt-0.5">
            {streak.qualifyingDaysCount} qualifying days total
          </div>
        </div>

        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="text-xs uppercase tracking-wider text-[#8A94A6]">7-Day Study Total</div>
          <div className="text-2xl font-semibold font-mono text-[#9D8DF1] mt-1.5">
            {streak.weeklyStudyHours}h
          </div>
          <div className="text-xs text-[#8A94A6] mt-0.5">
            Weekly budget: {streak.weeklyGoalHours}h
          </div>
        </div>

        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="text-xs uppercase tracking-wider text-[#8A94A6]">Badges Earned</div>
          <div className="text-2xl font-semibold font-mono text-white mt-1.5">
            {earned.length} / {BADGE_DEFINITIONS.length}
          </div>
          <div className="text-xs text-[#8A94A6] mt-0.5">
            {formatDecimalHours(totalFocusedMs)}h · {totalCompletedSessions} sessions
          </div>
        </div>
      </div>

      {/* 14-Day Consistency Strip */}
      <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">14-Day Discipline Strip</h3>
          <span className="text-xs text-[#8A94A6]">
            Secondary indicator · Cumulative hours remain primary
          </span>
        </div>
        <div className="grid grid-cols-7 sm:grid-cols-14 gap-2">
          {streak.recentDays.map((d) => (
            <div
              key={d.dateKey}
              title={`${d.dateKey}: ${d.studyMinutes}m`}
              className={`rounded-lg p-2 text-center border ${
                d.qualifies
                  ? 'bg-[#9D8DF1]/20 border-[#9D8DF1]/45 text-white'
                  : d.studyMinutes > 0
                    ? 'bg-[#171B26] border-[#2A3142] text-[#8A94A6]'
                    : 'bg-[#0B0D12] border-[#1A1F2B] text-[#4B5563]'
              }`}
            >
              <div className="text-[10px] font-mono">{d.dateKey.slice(5)}</div>
              <div className="text-xs font-mono font-semibold mt-0.5">
                {(d.studyMinutes / 60).toFixed(1)}h
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Badges Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {BADGE_DEFINITIONS.map((def) => {
          const unlocked = earnedMap.get(def.id);
          const IconComp = ICON_MAP[def.icon] || Award;
          return (
            <div
              key={def.id}
              className={`rounded-2xl p-5 border transition-colors ${
                unlocked
                  ? 'bg-[#151926] border-[#9D8DF1]/40'
                  : 'bg-[#11141C] border-[#222836] opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                    unlocked
                      ? 'bg-[#9D8DF1]/15 border-[#9D8DF1]/35 text-[#9D8DF1]'
                      : 'bg-[#171B26] border-[#222836] text-[#5A6478]'
                  }`}
                >
                  <IconComp className="w-5 h-5" />
                </div>
                {unlocked ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#34D399]/15 text-[#34D399] font-medium">
                    Earned
                  </span>
                ) : (
                  <Lock className="w-4 h-4 text-[#5A6478]" />
                )}
              </div>

              <div className="mt-4">
                <div className="text-sm font-semibold text-white">{def.name}</div>
                <p className="text-xs text-[#8A94A6] mt-1 leading-relaxed">{def.description}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#1E2432] flex items-center justify-between text-[11px]">
                <span className="text-[#8A94A6]">{def.conditionLabel}</span>
                {unlocked && (
                  <span className="font-mono text-[#9D8DF1]">
                    {formatLocalDateTime(unlocked.earnedAtMs)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
