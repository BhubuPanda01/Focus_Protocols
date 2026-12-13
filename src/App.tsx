import React, { useCallback, useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Award,
  Gift,
  History,
  LayoutDashboard,
  Minimize2,
  Power,
  Settings,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { BadgesView } from './components/BadgesView';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { ScratchCardsView } from './components/ScratchCardsView';
import { SettingsView } from './components/SettingsView';
import { SetupWizard } from './components/SetupWizard';
import { TimeBankView } from './components/TimeBankView';
import { DashboardSnapshot } from './shared/types';
import { playTone } from './utils/sound';

type NavTab = 'dashboard' | 'timebank' | 'rewards' | 'history' | 'badges' | 'settings';

export function App() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [liveElapsedMs, setLiveElapsedMs] = useState<number>(0);
  const [celebrationBanner, setCelebrationBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshSnapshot = useCallback(async () => {
    try {
      const snap = await window.missionAPI.getSnapshot();
      setSnapshot(snap);
      setLiveElapsedMs(snap.activeSession.elapsedMs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to connect to Mission Engine.');
    }
  }, []);

  useEffect(() => {
    refreshSnapshot();
    const unsub = window.missionAPI.onStateChanged((nextSnap) => {
      setSnapshot(nextSnap);
      setLiveElapsedMs(nextSnap.activeSession.elapsedMs);
    });
    return unsub;
  }, [refreshSnapshot]);

  // Live UI display derived strictly from persistent timestamps
  useEffect(() => {
    if (!snapshot) return;
    const { activeSession } = snapshot;

    const computeNow = () => {
      if (activeSession.status === 'RUNNING' && activeSession.startedAtMs !== null) {
        setLiveElapsedMs(
          Math.max(0, Date.now() - activeSession.startedAtMs - activeSession.totalPausedMs)
        );
      } else {
        setLiveElapsedMs(activeSession.elapsedMs);
      }
    };

    computeNow();
    const uiTick = setInterval(computeNow, 250);
    const countdownTick = setInterval(() => {
      refreshSnapshot();
    }, 30000);

    return () => {
      clearInterval(uiTick);
      clearInterval(countdownTick);
    };
  }, [
    snapshot?.activeSession.status,
    snapshot?.activeSession.startedAtMs,
    snapshot?.activeSession.totalPausedMs,
    snapshot?.activeSession.elapsedMs,
    refreshSnapshot,
  ]);

  if (errorMsg) {
    return (
      <div className="min-h-screen bg-[#0B0D12] text-white flex items-center justify-center p-6">
        <div className="bg-[#11141C] border border-[#F87171]/40 rounded-2xl p-6 max-w-md text-center space-y-3">
          <div className="text-sm font-semibold text-[#F87171]">Mission Engine Error</div>
          <div className="text-xs text-[#8A94A6]">{errorMsg}</div>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-[#0B0D12] text-[#8A94A6] flex items-center justify-center text-sm">
        Initializing Mission 23 May 2027...
      </div>
    );
  }

  if (!snapshot.settings.setupCompleted) {
    return (
      <SetupWizard
        initialSettings={snapshot.settings}
        onComplete={() => {
          refreshSnapshot();
        }}
      />
    );
  }

  const handleClockIn = async (note: string) => {
    await window.missionAPI.clockIn(note);
    playTone('clockIn', snapshot.settings.soundEnabled);
    await refreshSnapshot();
  };

  const handlePause = async () => {
    await window.missionAPI.pauseSession();
    await refreshSnapshot();
  };

  const handleResume = async () => {
    await window.missionAPI.resumeSession();
    playTone('clockIn', snapshot.settings.soundEnabled);
    await refreshSnapshot();
  };

  const handleClockOut = async () => {
    const res = await window.missionAPI.clockOut();
    playTone('clockOut', snapshot.settings.soundEnabled);
    if (res.newlyUnlockedCards.length > 0) {
      confetti({
        particleCount: 90,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#9D8DF1', '#C4B5FD', '#34D399'],
      });
      setCelebrationBanner(
        `Milestone Reached! Scratch Card #${res.newlyUnlockedCards[0].milestoneNumber} unlocked — head to Scratch Cards to reveal your reward.`
      );
    } else if (res.newlyEarnedBadges.length > 0) {
      playTone('badge', snapshot.settings.soundEnabled);
      setCelebrationBanner(
        `Achievement Unlocked: ${res.newlyEarnedBadges[0].name} — ${res.newlyEarnedBadges[0].description}`
      );
    }
    await refreshSnapshot();
  };

  const handleDismissRecovery = async () => {
    await window.missionAPI.dismissRecoveryBanner();
    await refreshSnapshot();
  };

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Mission Control', icon: LayoutDashboard },
    { id: 'timebank', label: 'Time Bank', icon: Wallet },
    {
      id: 'rewards',
      label: 'Scratch Cards',
      icon: Gift,
      badge: snapshot.unscratchedCardsCount > 0 ? snapshot.unscratchedCardsCount : undefined,
    },
    { id: 'history', label: 'Session History', icon: History },
    { id: 'badges', label: 'Badges & Streaks', icon: Award },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const bgClass =
    snapshot.settings.theme === 'midnight' ? 'bg-[#07090E]' : 'bg-[#0B0D12]';

  return (
    <div className={`min-h-screen ${bgClass} text-[#F3F4F6] flex flex-col md:flex-row`}>
      {/* Minimal Sidebar */}
      <aside className="w-full md:w-60 shrink-0 bg-[#0F1219] border-b md:border-b-0 md:border-r border-[#1E2432] flex flex-col justify-between p-4">
        <div className="space-y-6">
          <div className="px-2 pt-1">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-[#9D8DF1]">
              UPSC CSE 2027
            </div>
            <div className="text-sm font-semibold text-white mt-0.5">Mission 23 May</div>
          </div>

          <nav className="flex md:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#9D8DF1]/15 text-[#9D8DF1] border border-[#9D8DF1]/30'
                      : 'text-[#8A94A6] hover:text-white hover:bg-[#171B26] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#9D8DF1] text-[#0B0D12] text-[10px] font-bold">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden md:flex flex-col gap-1.5 pt-4 border-t border-[#1E2432]">
          <button
            onClick={() => window.missionAPI.minimizeToTray()}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[#8A94A6] hover:text-white hover:bg-[#171B26] transition-colors"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            Minimize to Tray
          </button>
          <button
            onClick={() => window.missionAPI.quitApp()}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[#8A94A6] hover:text-[#F87171] hover:bg-[#171B26] transition-colors"
          >
            <Power className="w-3.5 h-3.5" />
            Quit Application
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-5 sm:p-8">
        <div className="max-w-6xl mx-auto space-y-6">
          {celebrationBanner && (
            <div className="flex items-center justify-between gap-4 bg-[#9D8DF1]/15 border border-[#9D8DF1]/40 rounded-xl px-4 py-3 text-xs text-white">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-[#9D8DF1] shrink-0" />
                <span>{celebrationBanner}</span>
              </div>
              <button
                onClick={() => setCelebrationBanner(null)}
                className="text-[#9D8DF1] hover:text-white text-xs font-medium"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              snapshot={snapshot}
              liveElapsedMs={liveElapsedMs}
              onClockIn={handleClockIn}
              onPause={handlePause}
              onResume={handleResume}
              onClockOut={handleClockOut}
              onDismissRecovery={handleDismissRecovery}
              onRefresh={refreshSnapshot}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'timebank' && (
            <TimeBankView
              summary={snapshot.timeBank}
              activeNonStudy={snapshot.activeNonStudy}
              sleepState={snapshot.sleepState}
              onRefresh={refreshSnapshot}
            />
          )}

          {activeTab === 'rewards' && (
            <ScratchCardsView
              soundEnabled={snapshot.settings.soundEnabled}
              milestoneHours={snapshot.milestoneHoursTarget}
              hoursRemainingToNextReward={snapshot.hoursRemainingToNextReward}
              onRefresh={refreshSnapshot}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              totalFocusedMs={snapshot.totalFocusedMs}
              onRefresh={refreshSnapshot}
            />
          )}

          {activeTab === 'badges' && (
            <BadgesView
              streak={snapshot.streak}
              holidays={snapshot.holidays}
              totalFocusedMs={snapshot.totalFocusedMs}
              totalCompletedSessions={snapshot.totalCompletedSessions}
              onRefresh={refreshSnapshot}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={snapshot.settings}
              onSaved={() => refreshSnapshot()}
              onRefresh={refreshSnapshot}
            />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
