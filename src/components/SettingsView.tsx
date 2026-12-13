import React, { useMemo, useState } from 'react';
import { Download, Power, RotateCcw, Save, Upload } from 'lucide-react';
import { AppSettings, ThemeMode, TimeBudgetCategory } from '../shared/types';
import { formatHoursMinutesFromMinutes } from '../utils/format';

interface SettingsViewProps {
  settings: AppSettings;
  onSaved: (next: AppSettings) => void;
  onRefresh: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onSaved, onRefresh }) => {
  const [categories, setCategories] = useState<TimeBudgetCategory[]>(
    settings.nonStudyCategories.map((c) => ({ ...c }))
  );
  const [streakThreshold, setStreakThreshold] = useState(settings.dailyStreakThresholdMinutes);
  const [milestoneHours, setMilestoneHours] = useState(settings.rewardMilestoneHours);
  const [customTargetHours, setCustomTargetHours] = useState(settings.customTargetStudyHours);
  const [notificationsEnabled, setNotificationsEnabled] = useState(settings.notificationsEnabled);
  const [soundEnabled, setSoundEnabled] = useState(settings.soundEnabled);
  const [theme, setTheme] = useState<ThemeMode>(settings.theme);
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const totalNonStudyMinutes = useMemo(
    () => categories.reduce((sum, c) => sum + Math.max(0, c.allocatedMinutes), 0),
    [categories]
  );
  const dailyStudyMinutes = Math.max(0, 1440 - totalNonStudyMinutes);

  const updateCategory = (idx: number, h: number, m: number) => {
    const safeH = Math.max(0, Math.min(24, Math.floor(h || 0)));
    const safeM = Math.max(0, Math.min(59, Math.floor(m || 0)));
    setCategories((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, allocatedMinutes: safeH * 60 + safeM } : c))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      const next: AppSettings = {
        ...settings,
        nonStudyCategories: categories,
        dailyStreakThresholdMinutes: Math.max(15, streakThreshold),
        rewardMilestoneHours: Math.max(1, milestoneHours),
        customTargetStudyHours: Math.max(0, customTargetHours),
        notificationsEnabled,
        soundEnabled,
        theme,
      };
      const saved = await window.missionAPI.saveSettings(next);
      onSaved(saved);
      setStatusMsg({ type: 'ok', text: 'Settings saved.' });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save settings.',
      });
    }
  };

  const handleBackup = async () => {
    const res = await window.missionAPI.exportBackup();
    if (!res.canceled && res.filePath) {
      setStatusMsg({ type: 'ok', text: `Backup saved to ${res.filePath}` });
    }
  };

  const handleRestore = async () => {
    try {
      const res = await window.missionAPI.importBackup();
      if (!res.canceled) {
        await onRefresh();
        setStatusMsg({ type: 'ok', text: 'Backup restored successfully.' });
      }
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to restore backup.',
      });
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <form onSubmit={handleSave} className="space-y-6">
        {/* Daily 24h Allocation */}
        <section className="bg-[#11141C] border border-[#222836] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">Daily 24-Hour Time Allocation</h2>
              <p className="text-xs text-[#8A94A6] mt-0.5">
                Available Study Allocation:{' '}
                <span className="font-mono text-[#9D8DF1] font-semibold">
                  {formatHoursMinutesFromMinutes(dailyStudyMinutes)}
                </span>{' '}
                · Non-Study:{' '}
                <span className="font-mono text-white">
                  {formatHoursMinutesFromMinutes(totalNonStudyMinutes)}
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {categories.map((cat, idx) => {
              const h = Math.floor(cat.allocatedMinutes / 60);
              const m = cat.allocatedMinutes % 60;
              return (
                <div
                  key={cat.key}
                  className="flex items-center justify-between gap-3 bg-[#171B26]/70 border border-[#222836] rounded-xl px-4 py-2.5"
                >
                  <span className="text-xs font-medium text-white truncate">{cat.label}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={0}
                      max={24}
                      value={h}
                      onChange={(e) => updateCategory(idx, Number(e.target.value), m)}
                      className="w-12 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2 py-1 text-center font-mono text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
                    />
                    <span className="text-[11px] text-[#8A94A6]">h</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={m}
                      onChange={(e) => updateCategory(idx, h, Number(e.target.value))}
                      className="w-12 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2 py-1 text-center font-mono text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
                    />
                    <span className="text-[11px] text-[#8A94A6]">m</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Challenge & Preferences */}
        <section className="bg-[#11141C] border border-[#222836] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Challenge & Preferences</h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#8A94A6] mb-1.5">
                Daily Streak Threshold (min)
              </label>
              <input
                type="number"
                min={15}
                max={720}
                value={streakThreshold}
                onChange={(e) => setStreakThreshold(Number(e.target.value))}
                className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#8A94A6] mb-1.5">
                Reward Milestone (hours)
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={milestoneHours}
                onChange={(e) => setMilestoneHours(Number(e.target.value))}
                className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#8A94A6] mb-1.5">
                Custom Total Target (0 = Auto)
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={customTargetHours}
                onChange={(e) => setCustomTargetHours(Number(e.target.value))}
                className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            <label className="flex items-center gap-2.5 text-xs text-white cursor-pointer">
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
                className="accent-[#9D8DF1]"
              />
              Desktop Notifications
            </label>

            <label className="flex items-center gap-2.5 text-xs text-white cursor-pointer">
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
                className="accent-[#9D8DF1]"
              />
              Subtle Sound Chimes
            </label>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8A94A6]">Theme:</span>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemeMode)}
                className="bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
              >
                <option value="dark">Charcoal Dark</option>
                <option value="midnight">Midnight</option>
              </select>
            </div>
          </div>

          {statusMsg && (
            <div
              className={`text-xs px-3 py-2 rounded-lg ${
                statusMsg.type === 'ok'
                  ? 'bg-[#34D399]/10 text-[#34D399]'
                  : 'bg-[#F87171]/10 text-[#F87171]'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#9D8DF1] hover:bg-[#8B7AE8] text-[#0B0D12] text-xs font-semibold transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              Save Settings
            </button>
          </div>
        </section>
      </form>

      {/* Data Backup & Application Lifecycle */}
      <section className="bg-[#11141C] border border-[#222836] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleBackup}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#171B26] hover:bg-[#1E2432] border border-[#2A3142] text-xs font-medium text-white transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#9D8DF1]" />
            Backup SQLite DB
          </button>
          <button
            onClick={handleRestore}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#171B26] hover:bg-[#1E2432] border border-[#2A3142] text-xs font-medium text-white transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-[#9D8DF1]" />
            Restore Backup
          </button>
          <button
            onClick={() => window.missionAPI.exportHistoryCsv()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#171B26] hover:bg-[#1E2432] border border-[#2A3142] text-xs font-medium text-white transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#34D399]" />
            Export History CSV
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!confirmReset ? (
            <button
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FBBF24]/10 hover:bg-[#FBBF24]/20 border border-[#FBBF24]/35 text-xs font-semibold text-[#FBBF24] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Everything
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={async () => {
                  await window.missionAPI.resetAllData();
                  setConfirmReset(false);
                  await onRefresh();
                }}
                className="px-3.5 py-2 rounded-xl bg-[#F87171] text-[#0B0D12] text-xs font-semibold"
              >
                Confirm Reset All Data
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-xl text-xs text-[#8A94A6] hover:text-white"
              >
                Cancel
              </button>
            </div>
          )}

          <button
            onClick={() => window.missionAPI.quitApp()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F87171]/15 hover:bg-[#F87171]/25 border border-[#F87171]/35 text-xs font-semibold text-[#F87171] transition-colors"
          >
            <Power className="w-3.5 h-3.5" />
            Quit Application
          </button>
        </div>
      </section>
    </div>
  );
};
