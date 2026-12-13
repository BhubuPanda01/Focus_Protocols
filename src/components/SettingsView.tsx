import React, { useState } from 'react';
import { Download, Power, RotateCcw, Save, Upload } from 'lucide-react';
import { AppSettings, ThemeMode } from '../shared/types';

interface SettingsViewProps {
  settings: AppSettings;
  onSaved: (next: AppSettings) => void;
  onRefresh: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onSaved, onRefresh }) => {
  const [dailyTargetHours, setDailyTargetHours] = useState(settings.dailyStudyTargetHours || 13);
  const [streakThreshold, setStreakThreshold] = useState(settings.dailyStreakThresholdMinutes);
  const [milestoneHours, setMilestoneHours] = useState(settings.rewardMilestoneHours);
  const [customTargetHours, setCustomTargetHours] = useState(settings.customTargetStudyHours);
  const [notificationsEnabled, setNotificationsEnabled] = useState(settings.notificationsEnabled);
  const [soundEnabled, setSoundEnabled] = useState(settings.soundEnabled);
  const [theme, setTheme] = useState<ThemeMode>(settings.theme);
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      const next: AppSettings = {
        ...settings,
        dailyStudyTargetHours: Math.max(1, Math.min(24, Number(dailyTargetHours) || 13)),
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
        <section className="bg-[#10141E] border border-[#1F2738] rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-white">Mission Targets &amp; Preferences</h2>
            <p className="text-xs text-[#8A94A6] mt-0.5">
              All progress is tracked in cumulative study hours until 20 May 2027, 23:59:59.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#8A94A6] mb-1.5">
                Daily Study Target (Hours / 24h)
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={dailyTargetHours}
                onChange={(e) => setDailyTargetHours(Number(e.target.value))}
                className="w-full bg-[#090B10] border border-[#2A3347] rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#8A94A6] mb-1.5">
                Daily Streak Threshold (Minutes)
              </label>
              <input
                type="number"
                min={15}
                max={720}
                value={streakThreshold}
                onChange={(e) => setStreakThreshold(Number(e.target.value))}
                className="w-full bg-[#090B10] border border-[#2A3347] rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#8A94A6] mb-1.5">
                Reward Milestone (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={milestoneHours}
                onChange={(e) => setMilestoneHours(Number(e.target.value))}
                className="w-full bg-[#090B10] border border-[#2A3347] rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#8A94A6] mb-1.5">
                Custom Total Target Hours (0 = Auto)
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={customTargetHours}
                onChange={(e) => setCustomTargetHours(Number(e.target.value))}
                className="w-full bg-[#090B10] border border-[#2A3347] rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            <label className="flex items-center gap-2.5 text-xs text-white cursor-pointer">
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
                className="accent-[#F59E0B]"
              />
              Desktop Notifications
            </label>

            <label className="flex items-center gap-2.5 text-xs text-white cursor-pointer">
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
                className="accent-[#F59E0B]"
              />
              Subtle Sound Chimes
            </label>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8A94A6]">Theme:</span>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemeMode)}
                className="bg-[#090B10] border border-[#2A3347] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#F59E0B]"
              >
                <option value="obsidian-gold">Obsidian Gold</option>
                <option value="midnight-indigo">Midnight Indigo</option>
                <option value="charcoal-lavender">Charcoal Lavender</option>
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
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#090B10] text-xs font-semibold transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              Save Settings
            </button>
          </div>
        </section>
      </form>

      {/* Data Backup & Application Lifecycle */}
      <section className="bg-[#10141E] border border-[#1F2738] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleBackup}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161B28] hover:bg-[#1E2434] border border-[#2A3347] text-xs font-medium text-white transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#FBBF24]" />
            Backup SQLite DB
          </button>
          <button
            onClick={handleRestore}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161B28] hover:bg-[#1E2434] border border-[#2A3347] text-xs font-medium text-white transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-[#FBBF24]" />
            Restore Backup
          </button>
          <button
            onClick={() => window.missionAPI.exportHistoryCsv()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161B28] hover:bg-[#1E2434] border border-[#2A3347] text-xs font-medium text-white transition-colors"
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
                className="px-3.5 py-2 rounded-xl bg-[#F87171] text-[#090B10] text-xs font-semibold"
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
