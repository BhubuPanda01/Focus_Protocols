import React, { useEffect, useMemo, useState } from 'react';
import { Coffee, Download, Edit3, FileText, History as HistoryIcon } from 'lucide-react';
import { BreakLogEntry, SessionAuditEntry, StudySession } from '../shared/types';
import {
  formatDateKeyLabel,
  formatDecimalHours,
  formatHoursMinutesFromMinutes,
  formatHoursMinutesFromMs,
  formatLocalDateTime,
  formatLocalTime,
} from '../utils/format';

interface HistoryViewProps {
  totalFocusedMs: number;
  onRefresh: () => Promise<void>;
}

function toLocalDateTimeInputValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ totalFocusedMs, onRefresh }) => {
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [auditLog, setAuditLog] = useState<SessionAuditEntry[]>([]);
  const [breakLogs, setBreakLogs] = useState<BreakLogEntry[]>([]);
  const [viewMode, setViewMode] = useState<'sessions' | 'breaks' | 'audit'>('sessions');

  // Correction modal state
  const [editing, setEditing] = useState<StudySession | null>(null);
  const [startStr, setStartStr] = useState('');
  const [endStr, setEndStr] = useState('');
  const [pausedMin, setPausedMin] = useState(0);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const loadData = async () => {
    const [s, a, b] = await Promise.all([
      window.missionAPI.getSessions(),
      window.missionAPI.getAuditLog(),
      window.missionAPI.getBreakLogs(200),
    ]);
    setSessions(s);
    setAuditLog(a);
    setBreakLogs(b);
  };

  useEffect(() => {
    loadData();
  }, [totalFocusedMs]);

  const summaries = useMemo(() => {
    const now = Date.now();
    const weekAgo = now - 7 * 86400000;
    const nowDt = new Date(now);
    const monthPrefix = `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, '0')}`;

    let weekMs = 0;
    let monthMs = 0;
    for (const s of sessions) {
      if (s.startedAtMs >= weekAgo) weekMs += s.durationMs;
      if (s.dateKey.startsWith(monthPrefix)) monthMs += s.durationMs;
    }
    return { weekMs, monthMs };
  }, [sessions]);

  const openCorrection = (s: StudySession) => {
    setEditing(s);
    setStartStr(toLocalDateTimeInputValue(s.startedAtMs));
    setEndStr(toLocalDateTimeInputValue(s.endedAtMs));
    setPausedMin(Math.round(s.totalPausedMs / 60000));
    setReason('');
    setErr(null);
  };

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setErr(null);
    try {
      const newStart = new Date(startStr).getTime();
      const newEnd = new Date(endStr).getTime();
      await window.missionAPI.correctSession(
        editing.id,
        newStart,
        newEnd,
        Math.max(0, Math.round(pausedMin)) * 60000,
        reason
      );
      setEditing(null);
      await Promise.all([loadData(), onRefresh()]);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to save correction.');
    }
  };

  const handleExportCsv = async () => {
    await window.missionAPI.exportHistoryCsv();
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="text-xs uppercase tracking-wider text-[#8A94A6]">Last 7 Days</div>
          <div className="text-2xl font-semibold font-mono text-white mt-1.5">
            {formatHoursMinutesFromMs(summaries.weekMs)}
          </div>
          <div className="text-xs text-[#8A94A6] mt-0.5">
            {formatDecimalHours(summaries.weekMs)}h focused
          </div>
        </div>
        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="text-xs uppercase tracking-wider text-[#8A94A6]">This Month</div>
          <div className="text-2xl font-semibold font-mono text-white mt-1.5">
            {formatHoursMinutesFromMs(summaries.monthMs)}
          </div>
          <div className="text-xs text-[#8A94A6] mt-0.5">
            {formatDecimalHours(summaries.monthMs)}h focused
          </div>
        </div>
        <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-5">
          <div className="text-xs uppercase tracking-wider text-[#8A94A6]">All-Time Cumulative</div>
          <div className="text-2xl font-semibold font-mono text-[#9D8DF1] mt-1.5">
            {formatHoursMinutesFromMs(totalFocusedMs)}
          </div>
          <div className="text-xs text-[#8A94A6] mt-0.5">{sessions.length} completed sessions</div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setViewMode('sessions')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border ${
              viewMode === 'sessions'
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#FBBF24]'
                : 'bg-[#10141E] border-[#1F2738] text-[#8A94A6] hover:text-white'
            }`}
          >
            <HistoryIcon className="w-3.5 h-3.5" />
            Attendance Log ({sessions.length})
          </button>
          <button
            onClick={() => setViewMode('breaks')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border ${
              viewMode === 'breaks'
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#FBBF24]'
                : 'bg-[#10141E] border-[#1F2738] text-[#8A94A6] hover:text-white'
            }`}
          >
            <Coffee className="w-3.5 h-3.5" />
            Break Logs ({breakLogs.length})
          </button>
          <button
            onClick={() => setViewMode('audit')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border ${
              viewMode === 'audit'
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#FBBF24]'
                : 'bg-[#10141E] border-[#1F2738] text-[#8A94A6] hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Correction Audit Log ({auditLog.length})
          </button>
        </div>

        <button
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#11141C] hover:bg-[#171B26] border border-[#222836] text-xs font-medium text-white transition-colors"
        >
          <Download className="w-3.5 h-3.5 text-[#9D8DF1]" />
          Export CSV
        </button>
      </div>

      {/* Correction Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCorrection}
            className="w-full max-w-md bg-[#11141C] border border-[#2A3142] rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-semibold text-white">Correct Study Session</h3>
              <p className="text-xs text-[#8A94A6] mt-1">
                All manual adjustments are permanently recorded in the audit log.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#8A94A6] mb-1">Clock-In Time</label>
                <input
                  type="datetime-local"
                  required
                  value={startStr}
                  onChange={(e) => setStartStr(e.target.value)}
                  className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#8A94A6] mb-1">Clock-Out Time</label>
                <input
                  type="datetime-local"
                  required
                  value={endStr}
                  onChange={(e) => setEndStr(e.target.value)}
                  className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#8A94A6] mb-1">Paused Break (Minutes)</label>
                <input
                  type="number"
                  min={0}
                  value={pausedMin}
                  onChange={(e) => setPausedMin(Number(e.target.value))}
                  className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#9D8DF1]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#8A94A6] mb-1">
                  Audit Reason (Required)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Forgot to clock out before dinner"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
                />
              </div>
            </div>

            {err && <div className="text-xs text-[#F87171]">{err}</div>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg text-xs text-[#8A94A6] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#9D8DF1] text-[#0B0D12] text-xs font-semibold"
              >
                Save & Record Audit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Table */}
      {viewMode === 'sessions' ? (
        <div className="bg-[#11141C] border border-[#222836] rounded-2xl overflow-hidden">
          {sessions.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#8A94A6]">
              No completed study sessions yet. Clock in from the Dashboard to start tracking.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#171B26] text-[#8A94A6] uppercase tracking-wider border-b border-[#222836]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Clock In</th>
                    <th className="px-4 py-3 font-medium">Clock Out</th>
                    <th className="px-4 py-3 font-medium">Focused Duration</th>
                    <th className="px-4 py-3 font-medium">Subject / Note</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2432]">
                  {sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-[#171B26]/50">
                      <td className="px-4 py-3 text-white whitespace-nowrap">
                        {formatDateKeyLabel(s.dateKey)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#8A94A6]">
                        {formatLocalTime(s.startedAtMs)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#8A94A6]">
                        {formatLocalTime(s.endedAtMs)}
                      </td>
                      <td className="px-4 py-3 font-mono text-white font-medium">
                        {formatHoursMinutesFromMs(s.durationMs)}
                        {s.isCorrected && (
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[#FBBF24]/15 text-[#FBBF24]">
                            Corrected
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#8A94A6] max-w-xs truncate">
                        {s.note || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => openCorrection(s)}
                          className="inline-flex items-center gap-1 text-[#9D8DF1] hover:underline"
                        >
                          <Edit3 className="w-3 h-3" />
                          Correct
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : viewMode === 'breaks' ? (
        <div className="bg-[#10141E] border border-[#1F2738] rounded-2xl p-5 space-y-3">
          {breakLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#8A94A6]">
              No break breakdowns logged yet. When you re-clock in after a break, you can divide
              your away time across tags.
            </div>
          ) : (
            breakLogs.map((b) => (
              <div
                key={b.id}
                className="bg-[#161B28]/70 border border-[#1F2738] rounded-xl p-4 text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-white">
                    {formatDateKeyLabel(b.dateKey)} · {formatLocalTime(b.fromMs)} –{' '}
                    {formatLocalTime(b.toMs)}
                  </span>
                  <span className="font-mono text-[#FBBF24]">
                    {b.totalGapSeconds < 60
                      ? `${b.totalGapSeconds}s`
                      : formatHoursMinutesFromMinutes(Math.round(b.totalGapSeconds / 60))}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {b.segments.map((seg, idx) => (
                    <span
                      key={`${seg.tagKey}-${idx}`}
                      className="px-2.5 py-1 rounded-lg bg-[#090B10] border border-[#1F2738] text-[#E5E7EB]"
                    >
                      {seg.tagLabel}: <span className="font-mono text-[#FBBF24]">{seg.minutes}m</span>
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-[#10141E] border border-[#1F2738] rounded-2xl p-5 space-y-3">
          {auditLog.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#8A94A6]">
              No manual corrections have been made.
            </div>
          ) : (
            auditLog.map((entry) => (
              <div
                key={entry.id}
                className="bg-[#171B26]/70 border border-[#222836] rounded-xl p-4 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-white">Reason: {entry.reason}</span>
                  <span className="text-[#8A94A6] font-mono">
                    {formatLocalDateTime(entry.createdAtMs)}
                  </span>
                </div>
                <div className="text-[#8A94A6] font-mono">
                  Before: {formatHoursMinutesFromMs(entry.previousDurationMs)} → After:{' '}
                  <span className="text-[#9D8DF1]">
                    {formatHoursMinutesFromMs(entry.newDurationMs)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
