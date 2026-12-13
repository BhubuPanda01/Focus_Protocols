import React, { useMemo, useState } from 'react';
import { ArrowRight, Clock, ShieldCheck, Sparkles } from 'lucide-react';
import { AppSettings, TimeBudgetCategory } from '../shared/types';
import { formatHoursMinutesFromMinutes } from '../utils/format';

interface SetupWizardProps {
  initialSettings: AppSettings;
  onComplete: (saved: AppSettings) => void;
}

export const SetupWizard: React.FC<SetupWizardProps> = ({ initialSettings, onComplete }) => {
  const [categories, setCategories] = useState<TimeBudgetCategory[]>(
    initialSettings.nonStudyCategories.map((c) => ({ ...c }))
  );
  const [streakThresholdMinutes, setStreakThresholdMinutes] = useState<number>(
    initialSettings.dailyStreakThresholdMinutes
  );
  const [rewardMilestoneHours, setRewardMilestoneHours] = useState<number>(
    initialSettings.rewardMilestoneHours
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const totalNonStudyMinutes = useMemo(
    () => categories.reduce((sum, c) => sum + Math.max(0, c.allocatedMinutes), 0),
    [categories]
  );
  const dailyStudyMinutes = Math.max(0, 1440 - totalNonStudyMinutes);
  const isOverBudget = totalNonStudyMinutes > 1440 || dailyStudyMinutes < 60;

  const sleepCategory = categories.find((c) => c.key === 'sleep');
  const sleepWarning =
    sleepCategory && sleepCategory.allocatedMinutes < sleepCategory.recommendedMinMinutes
      ? 'Sleeping under 6 hours daily is not recommended for long-term UPSC retention.'
      : null;

  const updateCategoryHoursMinutes = (index: number, hours: number, minutes: number) => {
    const safeH = Math.max(0, Math.min(24, Math.floor(hours || 0)));
    const safeM = Math.max(0, Math.min(59, Math.floor(minutes || 0)));
    setCategories((prev) =>
      prev.map((c, idx) => (idx === index ? { ...c, allocatedMinutes: safeH * 60 + safeM } : c))
    );
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOverBudget) {
      setError('Total non-study time must leave at least 1 hour of study within 24 hours.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const next: AppSettings = {
        ...initialSettings,
        setupCompleted: true,
        nonStudyCategories: categories,
        dailyStreakThresholdMinutes: Math.max(15, streakThresholdMinutes),
        rewardMilestoneHours: Math.max(1, rewardMilestoneHours),
      };
      const saved = await window.missionAPI.saveSettings(next);
      onComplete(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save setup.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0D12] text-[#F3F4F6] flex items-center justify-center p-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-3xl bg-[#11141C] border border-[#222836] rounded-2xl p-8 shadow-2xl space-y-7"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#1E2432] pb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#9D8DF1]/10 border border-[#9D8DF1]/25 text-[#9D8DF1] text-xs font-medium mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              MISSION 23 MAY 2027 · INITIAL CALIBRATION
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Design Your 24-Hour Time Budget
            </h1>
            <p className="text-sm text-[#8A94A6] mt-1.5">
              Divide your 24 hours between essential life activities and focused UPSC preparation.
              Your progress runs on cumulative hours—never reset at midnight.
            </p>
          </div>
          <div className="text-right shrink-0 bg-[#171B26] border border-[#222836] rounded-xl px-4 py-3">
            <div className="text-[11px] uppercase tracking-wider text-[#8A94A6]">Target Exam</div>
            <div className="text-sm font-semibold text-white mt-0.5">UPSC CSE 2027</div>
            <div className="text-xs text-[#9D8DF1] font-mono mt-0.5">Deadline: 20 May 2027</div>
          </div>
        </div>

        {/* Live 24h Split Summary */}
        <div className="bg-[#171B26] border border-[#222836] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[#8A94A6]">24-Hour Allocation Balance</span>
            <span className="font-mono text-xs text-[#8A94A6]">Total: 24h 00m</span>
          </div>
          <div className="h-2.5 w-full bg-[#0B0D12] rounded-full overflow-hidden flex">
            <div
              className="bg-[#9D8DF1] transition-all duration-200"
              style={{ width: `${Math.min(100, (dailyStudyMinutes / 1440) * 100)}%` }}
            />
            <div
              className="bg-[#333B4F] transition-all duration-200"
              style={{ width: `${Math.min(100, (totalNonStudyMinutes / 1440) * 100)}%` }}
            />
          </div>
          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <div className="text-xs text-[#8A94A6]">A. Available Study Allocation</div>
              <div
                className={`text-xl font-semibold font-mono mt-0.5 ${
                  isOverBudget ? 'text-[#F87171]' : 'text-[#9D8DF1]'
                }`}
              >
                {formatHoursMinutesFromMinutes(dailyStudyMinutes)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#8A94A6]">B. Non-Study Essentials</div>
              <div className="text-xl font-semibold font-mono text-white mt-0.5">
                {formatHoursMinutesFromMinutes(totalNonStudyMinutes)}
              </div>
            </div>
          </div>
        </div>

        {/* Non-Study Categories */}
        <div className="space-y-2.5">
          <div className="text-xs font-medium uppercase tracking-wider text-[#8A94A6]">
            Non-Study Categories (Hours & Minutes)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {categories.map((cat, idx) => {
              const h = Math.floor(cat.allocatedMinutes / 60);
              const m = cat.allocatedMinutes % 60;
              return (
                <div
                  key={cat.key}
                  className="flex items-center justify-between gap-3 bg-[#171B26]/70 border border-[#222836] rounded-xl px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{cat.label}</div>
                    <div className="text-[11px] text-[#8A94A6]">
                      {cat.isEssentialHealth ? 'Essential health' : 'Flexible rollover'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={0}
                      max={24}
                      value={h}
                      onChange={(e) => updateCategoryHoursMinutes(idx, Number(e.target.value), m)}
                      className="w-12 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2 py-1 text-center font-mono text-sm text-white focus:outline-none focus:border-[#9D8DF1]"
                    />
                    <span className="text-xs text-[#8A94A6]">h</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={m}
                      onChange={(e) => updateCategoryHoursMinutes(idx, h, Number(e.target.value))}
                      className="w-12 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2 py-1 text-center font-mono text-sm text-white focus:outline-none focus:border-[#9D8DF1]"
                    />
                    <span className="text-xs text-[#8A94A6]">m</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Streak & Reward Calibration */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="bg-[#171B26]/70 border border-[#222836] rounded-xl p-4">
            <label className="block text-xs font-medium text-[#8A94A6] mb-2">
              Daily Minimum Study for Streak (Minutes)
            </label>
            <div className="flex items-center gap-3">
              <Clock className="w-4 h-4 text-[#9D8DF1]" />
              <input
                type="number"
                min={15}
                max={720}
                step={15}
                value={streakThresholdMinutes}
                onChange={(e) => setStreakThresholdMinutes(Number(e.target.value))}
                className="w-24 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-1.5 font-mono text-sm text-white focus:outline-none focus:border-[#9D8DF1]"
              />
              <span className="text-xs text-[#8A94A6]">
                ({formatHoursMinutesFromMinutes(streakThresholdMinutes)} / day)
              </span>
            </div>
          </div>

          <div className="bg-[#171B26]/70 border border-[#222836] rounded-xl p-4">
            <label className="block text-xs font-medium text-[#8A94A6] mb-2">
              Scratch Card Reward Milestone (Hours)
            </label>
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-[#9D8DF1]" />
              <input
                type="number"
                min={1}
                max={500}
                value={rewardMilestoneHours}
                onChange={(e) => setRewardMilestoneHours(Number(e.target.value))}
                className="w-24 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-1.5 font-mono text-sm text-white focus:outline-none focus:border-[#9D8DF1]"
              />
              <span className="text-xs text-[#8A94A6]">Default: 112h (16h × 7)</span>
            </div>
          </div>
        </div>

        {sleepWarning && (
          <div className="text-xs text-[#FBBF24] bg-[#FBBF24]/10 border border-[#FBBF24]/25 rounded-lg px-4 py-2.5">
            {sleepWarning}
          </div>
        )}

        {error && (
          <div className="text-xs text-[#F87171] bg-[#F87171]/10 border border-[#F87171]/25 rounded-lg px-4 py-2.5">
            {error}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving || isOverBudget}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#9D8DF1] hover:bg-[#8B7AE8] disabled:opacity-40 text-[#0B0D12] font-semibold text-sm transition-colors"
          >
            {saving ? 'Initializing Mission...' : 'Begin Mission 23 May 2027'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
