import React, { useState } from 'react';
import { ArrowRight, Clock, Flame, ShieldCheck, Sparkles } from 'lucide-react';
import { AppSettings } from '../shared/types';
import { formatHoursMinutesFromMinutes } from '../utils/format';

interface SetupWizardProps {
  initialSettings: AppSettings;
  onComplete: (saved: AppSettings) => void;
}

export const SetupWizard: React.FC<SetupWizardProps> = ({ initialSettings, onComplete }) => {
  const [dailyTargetHours, setDailyTargetHours] = useState<number>(
    initialSettings.dailyStudyTargetHours || 13
  );
  const [streakThresholdMinutes, setStreakThresholdMinutes] = useState<number>(
    initialSettings.dailyStreakThresholdMinutes
  );
  const [rewardMilestoneHours, setRewardMilestoneHours] = useState<number>(
    initialSettings.rewardMilestoneHours
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeDaily = Math.max(1, Math.min(24, Number(dailyTargetHours) || 13));
    setSaving(true);
    setError(null);
    try {
      const next: AppSettings = {
        ...initialSettings,
        setupCompleted: true,
        dailyStudyTargetHours: safeDaily,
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
    <div className="min-h-screen bg-[#090B10] text-[#F3F4F6] flex items-center justify-center p-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl bg-[#10141E] border border-[#1F2738] rounded-2xl p-8 shadow-2xl space-y-7"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#1A2130] pb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[#FBBF24] text-xs font-medium mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              MISSION 23 MAY 2027 · INITIAL CALIBRATION
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Set Your Mission Focus Target
            </h1>
            <p className="text-sm text-[#8A94A6] mt-1.5">
              Every hour counts. Your preparation runs on cumulative focused study hours—never
              reset at midnight.
            </p>
          </div>
          <div className="text-right shrink-0 bg-[#161B28] border border-[#1F2738] rounded-xl px-4 py-3">
            <div className="text-[11px] uppercase tracking-wider text-[#8A94A6]">Target Exam</div>
            <div className="text-sm font-semibold text-white mt-0.5">UPSC CSE 2027</div>
            <div className="text-xs text-[#FBBF24] font-mono mt-0.5">Deadline: 20 May 2027</div>
          </div>
        </div>

        {/* Daily Study Target out of 24h */}
        <div className="bg-[#161B28] border border-[#1F2738] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-white">
                Daily Study Target (out of 24 hours)
              </div>
              <div className="text-xs text-[#8A94A6] mt-0.5">
                Used to project your total available study hours until 20 May 2027.
              </div>
            </div>
            <div className="text-2xl font-mono font-semibold text-[#FBBF24]">
              {dailyTargetHours}h / 24h
            </div>
          </div>

          <input
            type="range"
            min={4}
            max={18}
            step={1}
            value={dailyTargetHours}
            onChange={(e) => setDailyTargetHours(Number(e.target.value))}
            className="w-full accent-[#F59E0B]"
          />

          <div className="flex items-center justify-between text-xs text-[#8A94A6] font-mono">
            <span>4h</span>
            <span className="text-white">Default: 13h / 24h</span>
            <span>18h</span>
          </div>
        </div>

        {/* Streak & Reward Calibration */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#161B28] border border-[#1F2738] rounded-xl p-4">
            <label className="block text-xs font-medium text-[#8A94A6] mb-2">
              Daily Minimum Study for Streak (Minutes)
            </label>
            <div className="flex items-center gap-3">
              <Flame className="w-4 h-4 text-[#FBBF24]" />
              <input
                type="number"
                min={15}
                max={720}
                step={15}
                value={streakThresholdMinutes}
                onChange={(e) => setStreakThresholdMinutes(Number(e.target.value))}
                className="w-24 bg-[#090B10] border border-[#2A3347] rounded-lg px-3 py-1.5 font-mono text-sm text-white focus:outline-none focus:border-[#F59E0B]"
              />
              <span className="text-xs text-[#8A94A6]">
                ({formatHoursMinutesFromMinutes(streakThresholdMinutes)} / day)
              </span>
            </div>
          </div>

          <div className="bg-[#161B28] border border-[#1F2738] rounded-xl p-4">
            <label className="block text-xs font-medium text-[#8A94A6] mb-2">
              Scratch Card Reward Milestone (Hours)
            </label>
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-[#FBBF24]" />
              <input
                type="number"
                min={1}
                max={500}
                value={rewardMilestoneHours}
                onChange={(e) => setRewardMilestoneHours(Number(e.target.value))}
                className="w-24 bg-[#090B10] border border-[#2A3347] rounded-lg px-3 py-1.5 font-mono text-sm text-white focus:outline-none focus:border-[#F59E0B]"
              />
              <span className="text-xs text-[#8A94A6]">Default: 112h</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#8A94A6] bg-[#161B28]/60 border border-[#1F2738] rounded-xl px-4 py-3">
          <Clock className="w-4 h-4 text-[#FBBF24] shrink-0" />
          <span>
            Major unit is always <strong className="text-white">Hours</strong>. Every time you
            re-clock in after a break, you can quickly divide your away time across tags.
          </span>
        </div>

        {error && (
          <div className="text-xs text-[#F87171] bg-[#F87171]/10 border border-[#F87171]/25 rounded-lg px-4 py-2.5">
            {error}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-40 text-[#090B10] font-semibold text-sm transition-colors"
          >
            {saving ? 'Initializing Mission...' : 'Begin Mission 23 May 2027'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
