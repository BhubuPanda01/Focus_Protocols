import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { Database as SqlJsDatabase, SqlJsStatic } from 'sql.js';
import {
  ActiveNonStudyState,
  ActiveSessionState,
  AppSettings,
  DailyCategoryUsage,
  EarnedBadge,
  HolidayEntry,
  NonStudyCategoryKey,
  RewardItem,
  ScratchCard,
  SessionAuditEntry,
  SleepLogState,
  StudySession,
  TimeBankTransaction,
} from '../shared/types';
import { DEFAULT_SETTINGS, getLocalDateKey } from './countdown';
import { DEFAULT_REWARDS } from './rewards';

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

async function getSqlJs(wasmPath?: string): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = initSqlJs(
      wasmPath
        ? {
            locateFile: () => wasmPath,
          }
        : undefined
    );
  }
  return sqlJsPromise;
}

export class MissionDatabase {
  private db!: SqlJsDatabase;
  private filePath: string | null;
  private wasmPath?: string;

  constructor(filePath: string | null = null, wasmPath?: string) {
    this.filePath = filePath;
    this.wasmPath = wasmPath;
  }

  async init(): Promise<void> {
    const SQL = await getSqlJs(this.wasmPath);
    if (this.filePath && fs.existsSync(this.filePath)) {
      const fileBuffer = fs.readFileSync(this.filePath);
      this.db = new SQL.Database(fileBuffer);
    } else {
      this.db = new SQL.Database();
    }

    this.db.run('PRAGMA foreign_keys = ON;');
    this.migrate();
    this.seedDefaults();
    this.persist();
  }

  private migrate(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        json TEXT NOT NULL,
        updated_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS active_session (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        status TEXT NOT NULL CHECK (status IN ('IDLE', 'RUNNING', 'PAUSED')),
        session_id TEXT,
        started_at_ms INTEGER,
        paused_at_ms INTEGER,
        total_paused_ms INTEGER NOT NULL DEFAULT 0,
        last_heartbeat_ms INTEGER,
        suspended_at_ms INTEGER,
        recovery_reason TEXT NOT NULL DEFAULT 'NONE',
        note TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS study_sessions (
        id TEXT PRIMARY KEY,
        date_key TEXT NOT NULL,
        started_at_ms INTEGER NOT NULL,
        ended_at_ms INTEGER NOT NULL,
        total_paused_ms INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER NOT NULL CHECK (duration_ms >= 0),
        note TEXT NOT NULL DEFAULT '',
        is_corrected INTEGER NOT NULL DEFAULT 0,
        created_at_ms INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_study_sessions_date_key ON study_sessions(date_key);

      CREATE TABLE IF NOT EXISTS session_audit_log (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        previous_started_at_ms INTEGER NOT NULL,
        previous_ended_at_ms INTEGER NOT NULL,
        previous_duration_ms INTEGER NOT NULL,
        new_started_at_ms INTEGER NOT NULL,
        new_ended_at_ms INTEGER NOT NULL,
        new_duration_ms INTEGER NOT NULL,
        reason TEXT NOT NULL,
        created_at_ms INTEGER NOT NULL,
        FOREIGN KEY (session_id) REFERENCES study_sessions(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS daily_category_usage (
        date_key TEXT NOT NULL,
        category_key TEXT NOT NULL,
        actual_minutes INTEGER NOT NULL CHECK (actual_minutes >= 0),
        credited_to_bank_minutes INTEGER NOT NULL DEFAULT 0 CHECK (credited_to_bank_minutes >= 0),
        PRIMARY KEY (date_key, category_key)
      );

      CREATE TABLE IF NOT EXISTS time_bank_transactions (
        id TEXT PRIMARY KEY,
        date_key TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('CREDIT_FROM_NON_STUDY', 'TRANSFER_TO_STUDY')),
        category_key TEXT,
        category_label TEXT NOT NULL,
        minutes INTEGER NOT NULL CHECK (minutes > 0),
        balance_after_minutes INTEGER NOT NULL CHECK (balance_after_minutes >= 0),
        note TEXT NOT NULL DEFAULT '',
        created_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rewards (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
        description TEXT NOT NULL DEFAULT '',
        enabled INTEGER NOT NULL DEFAULT 1,
        is_custom INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS scratch_cards (
        id TEXT PRIMARY KEY,
        milestone_number INTEGER NOT NULL UNIQUE,
        required_hours INTEGER NOT NULL,
        unlocked_at_ms INTEGER NOT NULL,
        scratched_at_ms INTEGER,
        redeemed_at_ms INTEGER,
        reward_id TEXT NOT NULL,
        reward_title TEXT NOT NULL,
        reward_category TEXT NOT NULL,
        reward_duration_minutes INTEGER NOT NULL,
        reward_description TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS earned_badges (
        badge_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        condition_label TEXT NOT NULL,
        category TEXT NOT NULL,
        icon TEXT NOT NULL,
        earned_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS active_non_study (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        status TEXT NOT NULL CHECK (status IN ('IDLE', 'RUNNING')),
        category_key TEXT,
        category_label TEXT NOT NULL DEFAULT '',
        started_at_ms INTEGER,
        note TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS sleep_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        is_sleeping INTEGER NOT NULL DEFAULT 0,
        sleep_started_at_ms INTEGER
      );

      CREATE TABLE IF NOT EXISTS holidays (
        date_key TEXT PRIMARY KEY,
        reason TEXT NOT NULL,
        created_at_ms INTEGER NOT NULL
      );
    `);
  }

  private seedDefaults(): void {
    const settingsRow = this.queryOne<{ json: string }>('SELECT json FROM settings WHERE id = 1');
    if (!settingsRow) {
      this.db.run('INSERT INTO settings (id, json, updated_at_ms) VALUES (1, ?, ?)', [
        JSON.stringify(DEFAULT_SETTINGS),
        Date.now(),
      ]);
    }

    const activeRow = this.queryOne<{ id: number }>('SELECT id FROM active_session WHERE id = 1');
    if (!activeRow) {
      this.db.run(
        `INSERT INTO active_session (id, status, session_id, started_at_ms, paused_at_ms, total_paused_ms, last_heartbeat_ms, suspended_at_ms, recovery_reason, note)
         VALUES (1, 'IDLE', NULL, NULL, NULL, 0, NULL, NULL, 'NONE', '')`
      );
    }

    const activeNonStudyRow = this.queryOne<{ id: number }>('SELECT id FROM active_non_study WHERE id = 1');
    if (!activeNonStudyRow) {
      this.db.run(
        `INSERT INTO active_non_study (id, status, category_key, category_label, started_at_ms, note)
         VALUES (1, 'IDLE', NULL, '', NULL, '')`
      );
    }

    const sleepRow = this.queryOne<{ id: number }>('SELECT id FROM sleep_state WHERE id = 1');
    if (!sleepRow) {
      this.db.run(`INSERT INTO sleep_state (id, is_sleeping, sleep_started_at_ms) VALUES (1, 0, NULL)`);
    }

    const rewardCount = this.queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM rewards');
    if (!rewardCount || rewardCount.cnt === 0) {
      this.runTransaction(() => {
        for (const r of DEFAULT_REWARDS) {
          this.db.run(
            `INSERT INTO rewards (id, title, category, duration_minutes, description, enabled, is_custom)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [r.id, r.title, r.category, r.durationMinutes, r.description, r.enabled ? 1 : 0, r.isCustom ? 1 : 0]
          );
        }
      });
    }
  }

  persist(): void {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const data = this.db.export();
    const buffer = Buffer.from(data);
    const tempPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tempPath, buffer);
    fs.renameSync(tempPath, this.filePath);
  }

  runTransaction<T>(fn: () => T): T {
    this.db.run('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.run('COMMIT');
      this.persist();
      return result;
    } catch (err) {
      try {
        this.db.run('ROLLBACK');
      } catch {
        // Ignore rollback error if not active
      }
      throw err;
    }
  }

  private queryAll<T>(sql: string, params: (string | number | null)[] = []): T[] {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as unknown as T);
    }
    stmt.free();
    return rows;
  }

  private queryOne<T>(sql: string, params: (string | number | null)[] = []): T | null {
    const rows = this.queryAll<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  // ---- Settings ----

  getSettings(): AppSettings {
    const row = this.queryOne<{ json: string }>('SELECT json FROM settings WHERE id = 1');
    if (!row) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(row.json) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      nonStudyCategories:
        parsed.nonStudyCategories && parsed.nonStudyCategories.length > 0
          ? parsed.nonStudyCategories
          : DEFAULT_SETTINGS.nonStudyCategories,
    };
  }

  saveSettings(next: AppSettings): AppSettings {
    this.runTransaction(() => {
      this.db.run('UPDATE settings SET json = ?, updated_at_ms = ? WHERE id = 1', [
        JSON.stringify(next),
        Date.now(),
      ]);
    });
    return next;
  }

  // ---- Active Session ----

  getRawActiveSession(): Omit<ActiveSessionState, 'elapsedMs'> {
    const row = this.queryOne<{
      status: 'IDLE' | 'RUNNING' | 'PAUSED';
      session_id: string | null;
      started_at_ms: number | null;
      paused_at_ms: number | null;
      total_paused_ms: number;
      last_heartbeat_ms: number | null;
      suspended_at_ms: number | null;
      recovery_reason: 'NONE' | 'CRASH_RECOVERY' | 'SYSTEM_SLEEP';
      note: string;
    }>('SELECT * FROM active_session WHERE id = 1');

    if (!row) {
      return {
        status: 'IDLE',
        sessionId: null,
        startedAtMs: null,
        pausedAtMs: null,
        totalPausedMs: 0,
        lastHeartbeatMs: null,
        suspendedAtMs: null,
        recoveryReason: 'NONE',
        note: '',
      };
    }

    return {
      status: row.status,
      sessionId: row.session_id,
      startedAtMs: row.started_at_ms,
      pausedAtMs: row.paused_at_ms,
      totalPausedMs: row.total_paused_ms ?? 0,
      lastHeartbeatMs: row.last_heartbeat_ms,
      suspendedAtMs: row.suspended_at_ms,
      recoveryReason: row.recovery_reason || 'NONE',
      note: row.note || '',
    };
  }

  updateActiveSession(state: Omit<ActiveSessionState, 'elapsedMs'>, persistNow = true): void {
    const exec = () => {
      this.db.run(
        `UPDATE active_session
         SET status = ?, session_id = ?, started_at_ms = ?, paused_at_ms = ?, total_paused_ms = ?,
             last_heartbeat_ms = ?, suspended_at_ms = ?, recovery_reason = ?, note = ?
         WHERE id = 1`,
        [
          state.status,
          state.sessionId,
          state.startedAtMs,
          state.pausedAtMs,
          state.totalPausedMs,
          state.lastHeartbeatMs,
          state.suspendedAtMs,
          state.recoveryReason,
          state.note,
        ]
      );
    };

    if (persistNow) {
      this.runTransaction(exec);
    } else {
      exec();
    }
  }

  // ---- Study Sessions & Audit ----

  insertStudySession(session: StudySession, inTransaction = false): void {
    const run = () => {
      this.db.run(
        `INSERT INTO study_sessions (id, date_key, started_at_ms, ended_at_ms, total_paused_ms, duration_ms, note, is_corrected, created_at_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          session.id,
          session.dateKey,
          session.startedAtMs,
          session.endedAtMs,
          session.totalPausedMs,
          session.durationMs,
          session.note,
          session.isCorrected ? 1 : 0,
          session.createdAtMs,
        ]
      );
    };
    if (inTransaction) {
      run();
    } else {
      this.runTransaction(run);
    }
  }

  getAllStudySessions(): StudySession[] {
    const rows = this.queryAll<{
      id: string;
      date_key: string;
      started_at_ms: number;
      ended_at_ms: number;
      total_paused_ms: number;
      duration_ms: number;
      note: string;
      is_corrected: number;
      created_at_ms: number;
    }>('SELECT * FROM study_sessions ORDER BY started_at_ms DESC');

    return rows.map((r) => ({
      id: r.id,
      dateKey: r.date_key,
      startedAtMs: r.started_at_ms,
      endedAtMs: r.ended_at_ms,
      totalPausedMs: r.total_paused_ms,
      durationMs: r.duration_ms,
      note: r.note,
      isCorrected: r.is_corrected === 1,
      createdAtMs: r.created_at_ms,
    }));
  }

  getStudySessionById(id: string): StudySession | null {
    const r = this.queryOne<{
      id: string;
      date_key: string;
      started_at_ms: number;
      ended_at_ms: number;
      total_paused_ms: number;
      duration_ms: number;
      note: string;
      is_corrected: number;
      created_at_ms: number;
    }>('SELECT * FROM study_sessions WHERE id = ?', [id]);
    if (!r) return null;
    return {
      id: r.id,
      dateKey: r.date_key,
      startedAtMs: r.started_at_ms,
      endedAtMs: r.ended_at_ms,
      totalPausedMs: r.total_paused_ms,
      durationMs: r.duration_ms,
      note: r.note,
      isCorrected: r.is_corrected === 1,
      createdAtMs: r.created_at_ms,
    };
  }

  correctStudySession(
    sessionId: string,
    newStartedAtMs: number,
    newEndedAtMs: number,
    newTotalPausedMs: number,
    reason: string,
    nowMs: number = Date.now()
  ): StudySession {
    if (newEndedAtMs < newStartedAtMs) {
      throw new Error('Clock-out time cannot be earlier than clock-in time.');
    }
    const newDurationMs = Math.max(0, newEndedAtMs - newStartedAtMs - Math.max(0, newTotalPausedMs));
    if (newDurationMs < 0) {
      throw new Error('Corrected duration cannot be negative.');
    }
    if (!reason.trim()) {
      throw new Error('A correction reason is required for the audit log.');
    }

    return this.runTransaction(() => {
      const existing = this.getStudySessionById(sessionId);
      if (!existing) {
        throw new Error('Study session not found.');
      }

      const newDateKey = getLocalDateKey(newStartedAtMs);
      const auditId = `aud-${nowMs}-${Math.random().toString(36).slice(2, 8)}`;

      this.db.run(
        `INSERT INTO session_audit_log
         (id, session_id, previous_started_at_ms, previous_ended_at_ms, previous_duration_ms,
          new_started_at_ms, new_ended_at_ms, new_duration_ms, reason, created_at_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          auditId,
          sessionId,
          existing.startedAtMs,
          existing.endedAtMs,
          existing.durationMs,
          newStartedAtMs,
          newEndedAtMs,
          newDurationMs,
          reason.trim(),
          nowMs,
        ]
      );

      this.db.run(
        `UPDATE study_sessions
         SET date_key = ?, started_at_ms = ?, ended_at_ms = ?, total_paused_ms = ?, duration_ms = ?, is_corrected = 1
         WHERE id = ?`,
        [newDateKey, newStartedAtMs, newEndedAtMs, newTotalPausedMs, newDurationMs, sessionId]
      );

      return {
        ...existing,
        dateKey: newDateKey,
        startedAtMs: newStartedAtMs,
        endedAtMs: newEndedAtMs,
        totalPausedMs: newTotalPausedMs,
        durationMs: newDurationMs,
        isCorrected: true,
      };
    });
  }

  getAuditLog(): SessionAuditEntry[] {
    const rows = this.queryAll<{
      id: string;
      session_id: string;
      previous_started_at_ms: number;
      previous_ended_at_ms: number;
      previous_duration_ms: number;
      new_started_at_ms: number;
      new_ended_at_ms: number;
      new_duration_ms: number;
      reason: string;
      created_at_ms: number;
    }>('SELECT * FROM session_audit_log ORDER BY created_at_ms DESC');

    return rows.map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      previousStartedAtMs: r.previous_started_at_ms,
      previousEndedAtMs: r.previous_ended_at_ms,
      previousDurationMs: r.previous_duration_ms,
      newStartedAtMs: r.new_started_at_ms,
      newEndedAtMs: r.new_ended_at_ms,
      newDurationMs: r.new_duration_ms,
      reason: r.reason,
      createdAtMs: r.created_at_ms,
    }));
  }

  getTotalFocusedMs(): number {
    const row = this.queryOne<{ total: number | null }>('SELECT SUM(duration_ms) as total FROM study_sessions');
    return row?.total ?? 0;
  }

  getTodayFocusedMs(dateKey: string): number {
    const row = this.queryOne<{ total: number | null }>(
      'SELECT SUM(duration_ms) as total FROM study_sessions WHERE date_key = ?',
      [dateKey]
    );
    return row?.total ?? 0;
  }

  // ---- Time Bank & Daily Usage ----

  getDailyCategoryUsages(dateKey: string): DailyCategoryUsage[] {
    const rows = this.queryAll<{
      date_key: string;
      category_key: NonStudyCategoryKey;
      actual_minutes: number;
      credited_to_bank_minutes: number;
    }>('SELECT * FROM daily_category_usage WHERE date_key = ?', [dateKey]);

    return rows.map((r) => ({
      dateKey: r.date_key,
      categoryKey: r.category_key,
      actualMinutes: r.actual_minutes,
      creditedToBankMinutes: r.credited_to_bank_minutes,
    }));
  }

  upsertDailyCategoryUsage(usage: DailyCategoryUsage, inTransaction = false): void {
    const run = () => {
      this.db.run(
        `INSERT INTO daily_category_usage (date_key, category_key, actual_minutes, credited_to_bank_minutes)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(date_key, category_key) DO UPDATE SET
           actual_minutes = excluded.actual_minutes,
           credited_to_bank_minutes = excluded.credited_to_bank_minutes`,
        [usage.dateKey, usage.categoryKey, usage.actualMinutes, usage.creditedToBankMinutes]
      );
    };
    if (inTransaction) run();
    else this.runTransaction(run);
  }

  getTimeBankBalanceMinutes(): number {
    const row = this.queryOne<{ balance_after_minutes: number }>(
      'SELECT balance_after_minutes FROM time_bank_transactions ORDER BY created_at_ms DESC, rowid DESC LIMIT 1'
    );
    return row ? row.balance_after_minutes : 0;
  }

  getTodayTransferredToStudyMinutes(dateKey: string): number {
    const row = this.queryOne<{ total: number | null }>(
      `SELECT SUM(minutes) as total FROM time_bank_transactions
       WHERE date_key = ? AND type = 'TRANSFER_TO_STUDY'`,
      [dateKey]
    );
    return row?.total ?? 0;
  }

  getTotalAdditionalStudyObtainedMinutes(): number {
    const row = this.queryOne<{ total: number | null }>(
      `SELECT SUM(minutes) as total FROM time_bank_transactions WHERE type = 'TRANSFER_TO_STUDY'`
    );
    return row?.total ?? 0;
  }

  getTimeBankTransactions(limit = 100): TimeBankTransaction[] {
    const rows = this.queryAll<{
      id: string;
      date_key: string;
      type: 'CREDIT_FROM_NON_STUDY' | 'TRANSFER_TO_STUDY';
      category_key: NonStudyCategoryKey | null;
      category_label: string;
      minutes: number;
      balance_after_minutes: number;
      note: string;
      created_at_ms: number;
    }>('SELECT * FROM time_bank_transactions ORDER BY created_at_ms DESC, rowid DESC LIMIT ?', [limit]);

    return rows.map((r) => ({
      id: r.id,
      dateKey: r.date_key,
      type: r.type,
      categoryKey: r.category_key,
      categoryLabel: r.category_label,
      minutes: r.minutes,
      balanceAfterMinutes: r.balance_after_minutes,
      note: r.note,
      createdAtMs: r.created_at_ms,
    }));
  }

  insertTimeBankTransaction(tx: TimeBankTransaction, inTransaction = false): void {
    const run = () => {
      this.db.run(
        `INSERT INTO time_bank_transactions
         (id, date_key, type, category_key, category_label, minutes, balance_after_minutes, note, created_at_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tx.id,
          tx.dateKey,
          tx.type,
          tx.categoryKey,
          tx.categoryLabel,
          tx.minutes,
          tx.balanceAfterMinutes,
          tx.note,
          tx.createdAtMs,
        ]
      );
    };
    if (inTransaction) run();
    else this.runTransaction(run);
  }

  // ---- Rewards & Scratch Cards ----

  getAllRewards(): RewardItem[] {
    const rows = this.queryAll<{
      id: string;
      title: string;
      category: RewardItem['category'];
      duration_minutes: number;
      description: string;
      enabled: number;
      is_custom: number;
    }>('SELECT * FROM rewards ORDER BY is_custom DESC, category ASC, title ASC');

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      durationMinutes: r.duration_minutes,
      description: r.description,
      enabled: r.enabled === 1,
      isCustom: r.is_custom === 1,
    }));
  }

  upsertReward(reward: RewardItem): RewardItem {
    this.runTransaction(() => {
      this.db.run(
        `INSERT INTO rewards (id, title, category, duration_minutes, description, enabled, is_custom)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           category = excluded.category,
           duration_minutes = excluded.duration_minutes,
           description = excluded.description,
           enabled = excluded.enabled`,
        [
          reward.id,
          reward.title,
          reward.category,
          reward.durationMinutes,
          reward.description,
          reward.enabled ? 1 : 0,
          reward.isCustom ? 1 : 0,
        ]
      );
    });
    return reward;
  }

  deleteCustomReward(id: string): void {
    this.runTransaction(() => {
      this.db.run('DELETE FROM rewards WHERE id = ? AND is_custom = 1', [id]);
    });
  }

  getAllScratchCards(): ScratchCard[] {
    const rows = this.queryAll<{
      id: string;
      milestone_number: number;
      required_hours: number;
      unlocked_at_ms: number;
      scratched_at_ms: number | null;
      redeemed_at_ms: number | null;
      reward_id: string;
      reward_title: string;
      reward_category: ScratchCard['rewardCategory'];
      reward_duration_minutes: number;
      reward_description: string;
    }>('SELECT * FROM scratch_cards ORDER BY milestone_number DESC');

    return rows.map((r) => ({
      id: r.id,
      milestoneNumber: r.milestone_number,
      requiredHours: r.required_hours,
      unlockedAtMs: r.unlocked_at_ms,
      scratchedAtMs: r.scratched_at_ms,
      redeemedAtMs: r.redeemed_at_ms,
      rewardId: r.reward_id,
      rewardTitle: r.reward_title,
      rewardCategory: r.reward_category,
      rewardDurationMinutes: r.reward_duration_minutes,
      rewardDescription: r.reward_description,
    }));
  }

  insertScratchCard(card: ScratchCard, inTransaction = false): void {
    const run = () => {
      this.db.run(
        `INSERT OR IGNORE INTO scratch_cards
         (id, milestone_number, required_hours, unlocked_at_ms, scratched_at_ms, redeemed_at_ms,
          reward_id, reward_title, reward_category, reward_duration_minutes, reward_description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          card.id,
          card.milestoneNumber,
          card.requiredHours,
          card.unlockedAtMs,
          card.scratchedAtMs,
          card.redeemedAtMs,
          card.rewardId,
          card.rewardTitle,
          card.rewardCategory,
          card.rewardDurationMinutes,
          card.rewardDescription,
        ]
      );
    };
    if (inTransaction) run();
    else this.runTransaction(run);
  }

  markScratchCardScratched(cardId: string, nowMs: number = Date.now()): ScratchCard | null {
    return this.runTransaction(() => {
      this.db.run('UPDATE scratch_cards SET scratched_at_ms = COALESCE(scratched_at_ms, ?) WHERE id = ?', [
        nowMs,
        cardId,
      ]);
      const cards = this.getAllScratchCards();
      return cards.find((c) => c.id === cardId) ?? null;
    });
  }

  markScratchCardRedeemed(cardId: string, nowMs: number = Date.now()): ScratchCard | null {
    return this.runTransaction(() => {
      const cards = this.getAllScratchCards();
      const target = cards.find((c) => c.id === cardId);
      if (!target) return null;
      if (!target.scratchedAtMs) {
        throw new Error('Scratch the card to reveal the reward before redeeming.');
      }
      this.db.run('UPDATE scratch_cards SET redeemed_at_ms = COALESCE(redeemed_at_ms, ?) WHERE id = ?', [
        nowMs,
        cardId,
      ]);
      return { ...target, redeemedAtMs: target.redeemedAtMs ?? nowMs };
    });
  }

  // ---- Badges ----

  getEarnedBadges(): EarnedBadge[] {
    const rows = this.queryAll<{
      badge_id: string;
      name: string;
      description: string;
      condition_label: string;
      category: EarnedBadge['category'];
      icon: string;
      earned_at_ms: number;
    }>('SELECT * FROM earned_badges ORDER BY earned_at_ms DESC');

    return rows.map((r) => ({
      badgeId: r.badge_id,
      name: r.name,
      description: r.description,
      conditionLabel: r.condition_label,
      category: r.category,
      icon: r.icon,
      earnedAtMs: r.earned_at_ms,
    }));
  }

  insertEarnedBadge(badge: EarnedBadge, inTransaction = false): void {
    const run = () => {
      this.db.run(
        `INSERT OR IGNORE INTO earned_badges (badge_id, name, description, condition_label, category, icon, earned_at_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          badge.badgeId,
          badge.name,
          badge.description,
          badge.conditionLabel,
          badge.category,
          badge.icon,
          badge.earnedAtMs,
        ]
      );
    };
    if (inTransaction) run();
    else this.runTransaction(run);
  }

  // ---- Non-Study Break Timer, Sleep State & Holidays ----

  getRawActiveNonStudy(): Omit<ActiveNonStudyState, 'elapsedMs'> {
    const row = this.queryOne<{
      status: 'IDLE' | 'RUNNING';
      category_key: NonStudyCategoryKey | null;
      category_label: string;
      started_at_ms: number | null;
      note: string;
    }>('SELECT * FROM active_non_study WHERE id = 1');

    if (!row) {
      return {
        status: 'IDLE',
        categoryKey: null,
        categoryLabel: '',
        startedAtMs: null,
        note: '',
      };
    }

    return {
      status: row.status,
      categoryKey: row.category_key,
      categoryLabel: row.category_label || '',
      startedAtMs: row.started_at_ms,
      note: row.note || '',
    };
  }

  updateActiveNonStudy(state: Omit<ActiveNonStudyState, 'elapsedMs'>, persistNow = true): void {
    const exec = () => {
      this.db.run(
        `UPDATE active_non_study
         SET status = ?, category_key = ?, category_label = ?, started_at_ms = ?, note = ?
         WHERE id = 1`,
        [state.status, state.categoryKey, state.categoryLabel, state.startedAtMs, state.note]
      );
    };
    if (persistNow) this.runTransaction(exec);
    else exec();
  }

  getSleepState(): SleepLogState {
    const row = this.queryOne<{ is_sleeping: number; sleep_started_at_ms: number | null }>(
      'SELECT * FROM sleep_state WHERE id = 1'
    );
    if (!row) return { isSleeping: false, sleepStartedAtMs: null };
    return {
      isSleeping: row.is_sleeping === 1,
      sleepStartedAtMs: row.sleep_started_at_ms,
    };
  }

  updateSleepState(state: SleepLogState, persistNow = true): void {
    const exec = () => {
      this.db.run('UPDATE sleep_state SET is_sleeping = ?, sleep_started_at_ms = ? WHERE id = 1', [
        state.isSleeping ? 1 : 0,
        state.sleepStartedAtMs,
      ]);
    };
    if (persistNow) this.runTransaction(exec);
    else exec();
  }

  getHolidays(): HolidayEntry[] {
    const rows = this.queryAll<{ date_key: string; reason: string; created_at_ms: number }>(
      'SELECT * FROM holidays ORDER BY date_key DESC'
    );
    return rows.map((r) => ({
      dateKey: r.date_key,
      reason: r.reason,
      createdAtMs: r.created_at_ms,
    }));
  }

  upsertHoliday(entry: HolidayEntry, inTransaction = false): void {
    const run = () => {
      this.db.run(
        `INSERT INTO holidays (date_key, reason, created_at_ms)
         VALUES (?, ?, ?)
         ON CONFLICT(date_key) DO UPDATE SET reason = excluded.reason`,
        [entry.dateKey, entry.reason, entry.createdAtMs]
      );
    };
    if (inTransaction) run();
    else this.runTransaction(run);
  }

  deleteHoliday(dateKey: string): void {
    this.runTransaction(() => {
      this.db.run('DELETE FROM holidays WHERE date_key = ?', [dateKey]);
    });
  }

  resetAllData(): void {
    this.runTransaction(() => {
      this.db.run('DELETE FROM session_audit_log;');
      this.db.run('DELETE FROM study_sessions;');
      this.db.run('DELETE FROM daily_category_usage;');
      this.db.run('DELETE FROM time_bank_transactions;');
      this.db.run('DELETE FROM scratch_cards;');
      this.db.run('DELETE FROM earned_badges;');
      this.db.run('DELETE FROM holidays;');
      this.db.run(
        `UPDATE active_session SET status='IDLE', session_id=NULL, started_at_ms=NULL, paused_at_ms=NULL, total_paused_ms=0, last_heartbeat_ms=NULL, suspended_at_ms=NULL, recovery_reason='NONE', note='' WHERE id=1;`
      );
      this.db.run(
        `UPDATE active_non_study SET status='IDLE', category_key=NULL, category_label='', started_at_ms=NULL, note='' WHERE id=1;`
      );
      this.db.run(`UPDATE sleep_state SET is_sleeping=0, sleep_started_at_ms=NULL WHERE id=1;`);
      this.db.run('UPDATE settings SET json=?, updated_at_ms=? WHERE id=1;', [
        JSON.stringify(DEFAULT_SETTINGS),
        Date.now(),
      ]);
    });
  }

  // ---- Backup & Export ----

  exportDatabaseBinary(): Uint8Array {
    return this.db.export();
  }

  async importDatabaseBinary(buffer: Uint8Array): Promise<void> {
    const SQL = await getSqlJs(this.wasmPath);
    const nextDb = new SQL.Database(buffer);
    // Basic schema sanity check
    const check = nextDb.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='study_sessions'");
    if (!check || check.length === 0) {
      nextDb.close();
      throw new Error('Invalid backup file: missing study_sessions table.');
    }
    this.db.close();
    this.db = nextDb;
    this.db.run('PRAGMA foreign_keys = ON;');
    this.migrate();
    this.persist();
  }

  close(): void {
    this.db.close();
  }
}
