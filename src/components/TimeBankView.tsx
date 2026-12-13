import React, { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, HeartHandshake, Info, Wallet } from 'lucide-react';
import {
  DailyTimeBudgetSummary,
  NonStudyCategoryKey,
  TimeBankTransaction,
} from '../shared/types';
import { formatHoursMinutesFromMinutes, formatLocalDateTime } from '../utils/format';

interface TimeBankViewProps {
  summary: DailyTimeBudgetSummary;
  onRefresh: () => Promise<void>;
}

export const TimeBankView: React.FC<TimeBankViewProps> = ({ summary, onRefresh }) => {
  const [transactions, setTransactions] = useState<TimeBankTransaction[]>([]);
  const [actualInputs, setActualInputs] = useState<Record<string, { h: number; m: number }>>({});
  const [transferH, setTransferH] = useState(1);
  const [transferM, setTransferM] = useState(0);
  const [transferNote, setTransferNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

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
  }, [summary.dateKey, summary.categories.length]);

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
