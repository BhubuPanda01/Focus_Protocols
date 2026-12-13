import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Coffee,
  HeartHandshake,
  Info,
  Moon,
  Play,
  Square,
  Sun,
  Wallet,
} from 'lucide-react';
import {
  ActiveNonStudyState,
  DailyTimeBudgetSummary,
  NonStudyCategoryKey,
  SleepLogState,
  TimeBankTransaction,
} from '../shared/types';
import {
  formatClockTimer,
  formatHoursMinutesFromMinutes,
  formatLocalDateTime,
  formatLocalTime,
} from '../utils/format';

interface TimeBankViewProps {
  summary: DailyTimeBudgetSummary;
  activeNonStudy: ActiveNonStudyState;
  sleepState: SleepLogState;
  onRefresh: () => Promise<void>;
}

export const TimeBankView: React.FC<TimeBankViewProps> = ({
  summary,
  activeNonStudy,
  sleepState,
  onRefresh,
}) => {
  const [transactions, setTransactions] = useState<TimeBankTransaction[]>([]);
  const [actualInputs, setActualInputs] = useState<Record<string, { h: number; m: number }>>({});
  const [transferH, setTransferH] = useState(1);
  const [transferM, setTransferM] = useState(0);
  const [transferNote, setTransferNote] = useState('');
  const [selectedBreakCat, setSelectedBreakCat] = useState<NonStudyCategoryKey>('meals');
  const [breakElapsedMs, setBreakElapsedMs] = useState(activeNonStudy.elapsedMs);
  const [sleepElapsedMin, setSleepElapsedMin] = useState(0);
  const [bedTimeStr, setBedTimeStr] = useState('23:30');
  const [wakeTimeStr, setWakeTimeStr] = useState('06:30');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (activeNonStudy.status === 'RUNNING' && activeNonStudy.startedAtMs !== null) {
      const update = () =>
        setBreakElapsedMs(Math.max(0, Date.now() - (activeNonStudy.startedAtMs || Date.now())));
      update();
      const t = setInterval(update, 500);
      return () => clearInterval(t);
    } else {
      setBreakElapsedMs(0);
    }
  }, [activeNonStudy.status, activeNonStudy.startedAtMs]);

  useEffect(() => {
    if (sleepState.isSleeping && sleepState.sleepStartedAtMs !== null) {
      const update = () =>
        setSleepElapsedMin(
          Math.max(0, Math.floor((Date.now() - (sleepState.sleepStartedAtMs || Date.now())) / 60000))
        );
      update();
      const t = setInterval(update, 15000);
      return () => clearInterval(t);
    } else {
      setSleepElapsedMin(0);
    }
  }, [sleepState.isSleeping, sleepState.sleepStartedAtMs]);

  const loadTransactions = async () => {
    const txs = await window.missionAPI.getTimeBankTransactions(100);
    setTransactions(txs);
  };

  useEffect(() => {
    loadTransactions();
  }, [summary.timeBankBalanceMinutes]);

  useEffect(() => {
    const initial: Record<string, { h: number; m: number }> = {};
    for (const cat of summary.categories) {
      const val =
        cat.actualLoggedMinutes !== null ? cat.actualLoggedMinutes : cat.allocatedMinutes;
      initial[cat.key] = {
        h: Math.floor(val / 60),
        m: val % 60,
      };
    }
    setActualInputs(initial);
  }, [summary.dateKey, summary.categories]);

  const handleStartBreak = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await window.missionAPI.startNonStudyBreak(selectedBreakCat);
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to start break.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStopBreak = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await window.missionAPI.stopNonStudyBreak();
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Logged ${formatHoursMinutesFromMinutes(res.loggedMinutes)} to ${res.categoryLabel} (Today total: ${formatHoursMinutesFromMinutes(res.totalActualMinutesToday)}).`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to stop break.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStartSleep = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await window.missionAPI.startSleep();
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: 'Sleep timestamp saved. You can safely shut down your laptop now—open the app when you wake up to log your sleep.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to start sleep.' });
    } finally {
      setBusy(false);
    }
  };

  const handleWakeUp = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await window.missionAPI.wakeUpAndLogSleep(true);
      await Promise.all([onRefresh(), loadTransactions()]);
      setFeedback({
        type: res.creditResult.healthWarning ? 'warn' : 'ok',
        text: `Logged ${formatHoursMinutesFromMinutes(res.sleptMinutes)} of sleep.${
          res.creditResult.creditedMinutes > 0
            ? ` Credited +${formatHoursMinutesFromMinutes(res.creditResult.creditedMinutes)} unused sleep to Time Bank.`
            : ''
        }${res.creditResult.healthWarning ? ` ${res.creditResult.healthWarning}` : ''}`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to log wake up.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCalculateBedWakeSleep = async () => {
    const [bh, bm] = bedTimeStr.split(':').map(Number);
    const [wh, wm] = wakeTimeStr.split(':').map(Number);
    const bedMin = (bh || 0) * 60 + (bm || 0);
    const wakeMin = (wh || 0) * 60 + (wm || 0);
    const diff = wakeMin >= bedMin ? wakeMin - bedMin : 1440 - bedMin + wakeMin;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await window.missionAPI.logNonStudyUnused('sleep', diff, 'Bedtime/Wake-time log');
      await Promise.all([onRefresh(), loadTransactions()]);
      setFeedback({
        type: res.healthWarning ? 'warn' : 'ok',
        text: `Calculated ${formatHoursMinutesFromMinutes(diff)} sleep.${
          res.creditedMinutes > 0
            ? ` Credited +${formatHoursMinutesFromMinutes(res.creditedMinutes)} to Time Bank.`
            : ''
        }${res.healthWarning ? ` ${res.healthWarning}` : ''}`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to log sleep.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLogAndCredit = async (key: NonStudyCategoryKey) => {
    const entry = actualInputs[key];
    if (!entry) return;
    const totalMinutes = Math.max(0, Math.floor(entry.h || 0) * 60 + Math.floor(entry.m || 0));
    setBusy(true);
    setFeedback(null);
    try {
      const res = await window.missionAPI.logNonStudyUnused(key, totalMinutes);
      await Promise.all([onRefresh(), loadTransactions()]);
      if (res.healthWarning) {
        setFeedback({
          type: 'warn',
          text: `${res.creditedMinutes > 0 ? `Credited ${formatHoursMinutesFromMinutes(res.creditedMinutes)} to Time Bank. ` : ''}${res.healthWarning}`,
        });
      } else if (res.creditedMinutes > 0) {
        setFeedback({
          type: 'ok',
          text: `Credited ${formatHoursMinutesFromMinutes(res.creditedMinutes)} to your Flexible Time Bank.`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: 'Actual usage recorded. No additional unused minutes to credit.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to log non-study time.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTransferToStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    const totalMinutes = Math.floor(transferH || 0) * 60 + Math.floor(transferM || 0);
    setBusy(true);
    setFeedback(null);
    try {
      await window.missionAPI.transferToStudy(totalMinutes, transferNote);
      setTransferNote('');
      await Promise.all([onRefresh(), loadTransactions()]);
      setFeedback({
        type: 'ok',
        text: `Transferred ${formatHoursMinutesFromMinutes(totalMinutes)} from Time Bank into today's study allocation.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Transfer failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#8A94A6] uppercase tracking-wider">
            <span>Available Time Bank</span>
            <Wallet className="w-4 h-4 text-[#9D8DF1]" />
          </div>
          <div className="text-2xl font-semibold font-mono text-[#9D8DF1] mt-2">
            {formatHoursMinutesFromMinutes(summary.timeBankBalanceMinutes)}
          </div>
          <div className="text-xs text-[#8A94A6] mt-1">Rollover balance ready to use</div>
        </div>

        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="text-xs text-[#8A94A6] uppercase tracking-wider">Base Study Budget</div>
          <div className="text-2xl font-semibold font-mono text-white mt-2">
            {formatHoursMinutesFromMinutes(summary.baseAllocatedStudyMinutes)}
          </div>
          <div className="text-xs text-[#8A94A6] mt-1">
            24h − {formatHoursMinutesFromMinutes(summary.allocatedNonStudyMinutes)} non-study
          </div>
        </div>

        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="text-xs text-[#8A94A6] uppercase tracking-wider">Today&apos;s Study Target</div>
          <div className="text-2xl font-semibold font-mono text-[#34D399] mt-2">
            {formatHoursMinutesFromMinutes(summary.effectiveStudyAllocationMinutes)}
          </div>
          <div className="text-xs text-[#8A94A6] mt-1">
            +{formatHoursMinutesFromMinutes(summary.additionalStudyFromBankMinutes)} from bank today
          </div>
        </div>

        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="text-xs text-[#8A94A6] uppercase tracking-wider">
            Lifetime Extra Study
          </div>
          <div className="text-2xl font-semibold font-mono text-white mt-2">
            {formatHoursMinutesFromMinutes(summary.totalAdditionalStudyObtainedMinutes)}
          </div>
          <div className="text-xs text-[#8A94A6] mt-1">Total transferred from bank</div>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-xs border ${
            feedback.type === 'ok'
              ? 'bg-[#34D399]/10 border-[#34D399]/30 text-[#34D399]'
              : feedback.type === 'warn'
                ? 'bg-[#FBBF24]/10 border-[#FBBF24]/30 text-[#FBBF24]'
                : 'bg-[#F87171]/10 border-[#F87171]/30 text-[#F87171]'
          }`}
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Non-Study Break Timer & Shutdown-Safe Sleep Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Break / Non-Study Activity Timer */}
        <section className="bg-[#11141C] border border-[#222836] rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">Non-Study Break Timer</h2>
              <p className="text-xs text-[#8A94A6] mt-0.5">
                Track meals, exercise, bathing, or breaks in real time so your actual non-study
                usage is calculated automatically.
              </p>
            </div>
            <Coffee className="w-5 h-5 text-[#9D8DF1] shrink-0" />
          </div>

          {activeNonStudy.status === 'RUNNING' ? (
            <div className="bg-[#171B26] border border-[#9D8DF1]/35 rounded-xl p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs text-[#9D8DF1] font-medium">
                  Timing: {activeNonStudy.categoryLabel}
                </div>
                <div className="text-2xl font-mono font-semibold text-white mt-1">
                  {formatClockTimer(breakElapsedMs)}
                </div>
              </div>
              <button
                disabled={busy}
                onClick={handleStopBreak}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F87171]/15 hover:bg-[#F87171]/25 border border-[#F87171]/40 text-[#F87171] text-xs font-semibold transition-colors"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop & Log Break
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <select
                value={selectedBreakCat}
                onChange={(e) => setSelectedBreakCat(e.target.value as NonStudyCategoryKey)}
                className="flex-1 bg-[#0B0D12] border border-[#2A3142] rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
              >
                {summary.categories
                  .filter((c) => c.key !== 'sleep')
                  .map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
              </select>
              <button
                disabled={busy}
                onClick={handleStartBreak}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#9D8DF1] hover:bg-[#8B7AE8] text-[#0B0D12] text-xs font-semibold transition-colors shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Start Break Timer
              </button>
            </div>
          )}
        </section>

        {/* Shutdown-Safe Sleep Tracker */}
        <section className="bg-[#11141C] border border-[#222836] rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Sleep Tracker (Shutdown-Safe)
              </h2>
              <p className="text-xs text-[#8A94A6] mt-0.5">
                Click &ldquo;Going to Sleep&rdquo; before shutting down your laptop, or enter
                your bedtime &amp; wake time in the morning.
              </p>
            </div>
            <Moon className="w-5 h-5 text-[#9D8DF1] shrink-0" />
          </div>

          {sleepState.isSleeping && sleepState.sleepStartedAtMs ? (
            <div className="bg-[#171B26] border border-[#9D8DF1]/35 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#9D8DF1] font-medium">
                  Sleeping since {formatLocalTime(sleepState.sleepStartedAtMs)}
                </div>
                <div className="text-lg font-mono font-semibold text-white mt-0.5">
                  {formatHoursMinutesFromMinutes(sleepElapsedMin)} elapsed
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={busy}
                  onClick={() => window.missionAPI.cancelSleep().then(onRefresh)}
                  className="px-3 py-2 rounded-xl text-xs text-[#8A94A6] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  disabled={busy}
                  onClick={handleWakeUp}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#34D399]/15 hover:bg-[#34D399]/25 border border-[#34D399]/40 text-[#34D399] text-xs font-semibold transition-colors"
                >
                  <Sun className="w-3.5 h-3.5" />
                  I Woke Up · Log Sleep
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <button
                disabled={busy}
                onClick={handleStartSleep}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#171B26] hover:bg-[#1E2432] border border-[#2A3142] text-white text-xs font-medium transition-colors"
              >
                <Moon className="w-3.5 h-3.5 text-[#9D8DF1]" />
                Going to Sleep (Before Shutdown)
              </button>

              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="time"
                  value={bedTimeStr}
                  onChange={(e) => setBedTimeStr(e.target.value)}
                  className="bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2 py-1.5 font-mono text-white"
                />
                <span className="text-[#8A94A6]">→</span>
                <input
                  type="time"
                  value={wakeTimeStr}
                  onChange={(e) => setWakeTimeStr(e.target.value)}
                  className="bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2 py-1.5 font-mono text-white"
                />
                <button
                  disabled={busy}
                  onClick={handleCalculateBedWakeSleep}
                  className="px-3 py-1.5 rounded-lg bg-[#9D8DF1]/15 hover:bg-[#9D8DF1]/25 border border-[#9D8DF1]/35 text-[#9D8DF1] font-medium"
                >
                  Log
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Credit Unused Non-Study Hours */}
        <section className="lg:col-span-7 bg-[#11141C] border border-[#222836] rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Rollover Unused Non-Study Hours
              </h2>
              <p className="text-xs text-[#8A94A6] mt-1">
                Log your actual time spent on non-study activities today. Any unused allocation
                (within your 24h budget) can be banked for later study.
              </p>
            </div>
            <HeartHandshake className="w-5 h-5 text-[#8A94A6] shrink-0" />
          </div>

          <div className="space-y-2.5">
            {summary.categories.map((cat) => {
              const inp = actualInputs[cat.key] || {
                h: Math.floor(cat.allocatedMinutes / 60),
                m: cat.allocatedMinutes % 60,
              };
              const enteredMin = Math.floor(inp.h || 0) * 60 + Math.floor(inp.m || 0);
              const potentialCredit = Math.max(
                0,
                cat.allocatedMinutes - enteredMin - cat.creditedToBankMinutes
              );

              return (
                <div
                  key={cat.key}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#171B26]/70 border border-[#222836] rounded-xl px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-medium text-white">{cat.label}</div>
                    <div className="text-xs text-[#8A94A6] mt-0.5">
                      Allocated: <span className="font-mono text-white">{formatHoursMinutesFromMinutes(cat.allocatedMinutes)}</span>
                      {cat.creditedToBankMinutes > 0 && (
                        <span className="ml-2 text-[#34D399]">
                          · Banked: {formatHoursMinutesFromMinutes(cat.creditedToBankMinutes)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-[#8A94A6]">Actual:</span>
                    <input
                      type="number"
                      min={0}
                      max={24}
                      value={inp.h}
                      onChange={(e) =>
                        setActualInputs((prev) => ({
                          ...prev,
                          [cat.key]: { ...inp, h: Number(e.target.value) },
                        }))
                      }
                      className="w-12 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2 py-1 text-center font-mono text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
                    />
                    <span className="text-xs text-[#8A94A6]">h</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={inp.m}
                      onChange={(e) =>
                        setActualInputs((prev) => ({
                          ...prev,
                          [cat.key]: { ...inp, m: Number(e.target.value) },
                        }))
                      }
                      className="w-12 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2 py-1 text-center font-mono text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
                    />
                    <span className="text-xs text-[#8A94A6]">m</span>

                    <button
                      disabled={busy}
                      onClick={() => handleLogAndCredit(cat.key)}
                      className="ml-1 px-3 py-1.5 rounded-lg bg-[#9D8DF1]/15 hover:bg-[#9D8DF1]/25 border border-[#9D8DF1]/35 text-[#9D8DF1] text-xs font-medium transition-colors disabled:opacity-40"
                    >
                      {potentialCredit > 0
                        ? `Credit +${formatHoursMinutesFromMinutes(potentialCredit)}`
                        : 'Save'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Transfer Bank -> Study + Ledger */}
        <section className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleTransferToStudy}
            className="bg-[#11141C] border border-[#222836] rounded-2xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-white">Transfer Bank to Study</h2>
              <p className="text-xs text-[#8A94A6] mt-1">
                Convert available Flexible Time Bank hours into additional study allocation for
                today.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={transferH}
                  onChange={(e) => setTransferH(Number(e.target.value))}
                  className="w-16 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2.5 py-2 text-center font-mono text-sm text-white focus:outline-none focus:border-[#9D8DF1]"
                />
                <span className="text-xs text-[#8A94A6]">hours</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={transferM}
                  onChange={(e) => setTransferM(Number(e.target.value))}
                  className="w-16 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-2.5 py-2 text-center font-mono text-sm text-white focus:outline-none focus:border-[#9D8DF1]"
                />
                <span className="text-xs text-[#8A94A6]">mins</span>
              </div>
            </div>

            <input
              type="text"
              placeholder="Reason / note (e.g., Extra Ethics revision block)"
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
              className="w-full bg-[#0B0D12] border border-[#222836] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#5A6478] focus:outline-none focus:border-[#9D8DF1]"
            />

            <button
              type="submit"
              disabled={busy || summary.timeBankBalanceMinutes <= 0}
              className="w-full py-2.5 rounded-xl bg-[#9D8DF1] hover:bg-[#8B7AE8] disabled:opacity-40 text-[#0B0D12] font-semibold text-xs transition-colors"
            >
              Transfer to Study Allocation
            </button>
          </form>

          {/* Transfer History */}
          <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-semibold text-white">Transfer History</h3>
            {transactions.length === 0 ? (
              <div className="text-xs text-[#8A94A6] py-6 text-center">
                No time bank transactions recorded yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {transactions.map((tx) => {
                  const isCredit = tx.type === 'CREDIT_FROM_NON_STUDY';
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 bg-[#171B26]/60 border border-[#222836] rounded-xl px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4 text-[#34D399] shrink-0" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4 text-[#9D8DF1] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-white font-medium truncate">{tx.categoryLabel}</div>
                          <div className="text-[11px] text-[#8A94A6] truncate">
                            {formatLocalDateTime(tx.createdAtMs)} · {tx.note}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono">
                        <div className={isCredit ? 'text-[#34D399]' : 'text-[#9D8DF1]'}>
                          {isCredit ? '+' : '-'}
                          {formatHoursMinutesFromMinutes(tx.minutes)}
                        </div>
                        <div className="text-[10px] text-[#8A94A6]">
                          Bal: {formatHoursMinutesFromMinutes(tx.balanceAfterMinutes)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
