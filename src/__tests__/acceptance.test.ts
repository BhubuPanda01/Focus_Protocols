import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { computeExamCountdown, DEFAULT_SETTINGS, parseLocalDateTimeMs } from '../engines/countdown';
import { MissionDatabase } from '../engines/database';
import { MissionController } from '../engines/missionController';
import { DEFAULT_REWARDS } from '../engines/rewards';

describe('Mission 23 May 2027 — Acceptance Tests', () => {
  let tmpDir: string;
  let dbPath: string;
  let db: MissionDatabase;
  let controller: MissionController;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mission-2027-test-'));
    dbPath = path.join(tmpDir, 'mission.sqlite');
    db = new MissionDatabase(dbPath);
    await db.init();
    controller = new MissionController(db);
  });

  afterEach(() => {
    try {
      db.close();
    } catch {
      // already closed
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('TEST 1: Background/minimized timer calculates exact elapsed time from timestamps (10 minutes)', () => {
    const t0 = new Date(2026, 11, 13, 10, 0, 0).getTime();
    controller.clockIn('Polity Revision', t0);

    expect(() => controller.clockIn('Duplicate', t0 + 1000)).toThrow();

    const t10m = t0 + 10 * 60 * 1000;
    const active = controller.getActiveSession(t10m);
    expect(active.status).toBe('RUNNING');
    expect(active.elapsedMs).toBe(600000);

    controller.pauseSession(t10m);
    const tResume = t10m + 2 * 60 * 1000;
    controller.resumeSession(tResume);
    const tOut = tResume + 5 * 60 * 1000;
    const res = controller.clockOut(tOut);

    expect(res.session.durationMs).toBe(15 * 60 * 1000);
    expect(res.session.totalPausedMs).toBe(2 * 60 * 1000);
  });

  it('TEST 2 & 3: Recovers active session after restart/crash and pauses on system suspend', async () => {
    const t0 = new Date(2026, 11, 13, 14, 0, 0).getTime();
    controller.clockIn('Economy', t0);
    db.close();

    const db2 = new MissionDatabase(dbPath);
    await db2.init();
    const ctrl2 = new MissionController(db2);
    const recovered = ctrl2.recoverOnStartup(t0 + 180000);

    expect(recovered.status).toBe('RUNNING');
    expect(recovered.recoveryReason).toBe('CRASH_RECOVERY');
    expect(recovered.elapsedMs).toBe(180000);

    const suspended = ctrl2.onSystemSuspend(t0 + 300000);
    expect(suspended.status).toBe('PAUSED');
    expect(suspended.recoveryReason).toBe('SYSTEM_SLEEP');
    expect(ctrl2.getActiveSession(t0 + 3600000).elapsedMs).toBe(300000);

    db2.close();
  });

  it('TEST 4 & 5: Unlocks exactly 1 scratch card at 112h and a second card at 224h without auto-redeeming', () => {
    expect(DEFAULT_REWARDS.length).toBeGreaterThanOrEqual(40);
    expect(DEFAULT_SETTINGS.dailyStudyTargetHours).toBe(13);

    const base = new Date(2026, 11, 13, 6, 0, 0).getTime();
    let totalCardsUnlocked = 0;
    for (let i = 0; i < 8; i++) {
      const start = base + i * 86400000;
      controller.clockIn(`Block ${i + 1}`, start);
      const out = controller.clockOut(start + 14 * 3600000);
      totalCardsUnlocked += out.newlyUnlockedCards.length;
    }

    expect(totalCardsUnlocked).toBe(1);
    const cards1 = controller.getScratchCards();
    expect(cards1).toHaveLength(1);
    expect(cards1[0].milestoneNumber).toBe(1);
    expect(cards1[0].scratchedAtMs).toBeNull();
    expect(cards1[0].redeemedAtMs).toBeNull();

    expect(() => controller.redeemCard(cards1[0].id)).toThrow();

    const scratched = controller.scratchCard(cards1[0].id, base + 9 * 86400000);
    expect(scratched?.scratchedAtMs).not.toBeNull();
    expect(scratched?.redeemedAtMs).toBeNull();
    const redeemed = controller.redeemCard(cards1[0].id, base + 9 * 86400000 + 5000);
    expect(redeemed?.redeemedAtMs).not.toBeNull();

    for (let i = 8; i < 16; i++) {
      const start = base + i * 86400000;
      controller.clockIn(`Block ${i + 1}`, start);
      controller.clockOut(start + 14 * 3600000);
    }

    const cards2 = controller.getScratchCards();
    expect(cards2).toHaveLength(2);
    expect(cards2.map((c) => c.milestoneNumber).sort()).toEqual([1, 2]);
  });

  it('Re-Clock-In Break Detection: detects even 15s gaps and saves divided break segments', () => {
    const t0 = new Date(2026, 11, 13, 10, 0, 0).getTime();
    controller.clockIn('Session 1', t0);
    controller.clockOut(t0 + 3600000); // 11:00 AM

    // Re-clock in just 15 seconds later
    const reClockIn = t0 + 3600000 + 15000;
    controller.clockIn('Session 2', reClockIn);
    const snapShort = controller.getDashboardSnapshot(reClockIn + 5000);
    expect(snapShort.recentGap).not.toBeNull();
    expect(snapShort.recentGap?.gapSeconds).toBe(15);

    // Save divided 1-hour break (15m Meals + 30m Refreshment + 15m Sleep/Nap)
    const saved = controller.saveBreakLog(t0 + 3600000, t0 + 7200000, [
      { tagKey: 'meals', tagLabel: 'Meals & Hydration', minutes: 15 },
      { tagKey: 'refreshment', tagLabel: 'Brushing & Refreshment', minutes: 30 },
      { tagKey: 'sleep', tagLabel: 'Sleep / Nap', minutes: 15 },
    ]);
    expect(saved.segments).toHaveLength(3);
    expect(controller.getBreakLogs()).toHaveLength(1);
  });

  it('TEST 8: Completing 7 consecutive qualifying days unlocks First Discipline Badge', () => {
    const base = new Date(2026, 11, 13, 9, 0, 0).getTime();
    let unlockedNames: string[] = [];

    for (let day = 0; day < 7; day++) {
      const start = base + day * 86400000;
      controller.clockIn(`Day ${day + 1}`, start);
      const out = controller.clockOut(start + 3 * 3600000);
      unlockedNames.push(...out.newlyEarnedBadges.map((b) => b.name));
    }

    const snap = controller.getDashboardSnapshot(base + 6 * 86400000 + 4 * 3600000);
    expect(snap.streak.currentStreak).toBe(7);
    expect(unlockedNames).toContain('First Discipline Badge');
  });

  it('TEST 9 & 10: Persists all data across close/reopen, records session audit log, and computes accurate countdown', async () => {
    const t0 = new Date(2026, 11, 13, 10, 0, 0).getTime();
    controller.clockIn('History', t0);
    const out = controller.clockOut(t0 + 2 * 3600000);

    controller.correctSession(
      out.session.id,
      t0,
      t0 + 2.5 * 3600000,
      0,
      'Forgot to include 30m revision',
      t0 + 3 * 3600000
    );
    expect(controller.getAuditLog()).toHaveLength(1);
    db.close();

    const dbReopened = new MissionDatabase(dbPath);
    await dbReopened.init();
    const ctrlReopened = new MissionController(dbReopened);
    const snap = ctrlReopened.getDashboardSnapshot(t0 + 3 * 3600000);
    expect(snap.totalFocusedMs).toBe(2.5 * 3600000);
    expect(ctrlReopened.getAuditLog()).toHaveLength(1);

    const checkNow = parseLocalDateTimeMs('2027-05-20T21:59:59');
    const countdown = computeExamCountdown(DEFAULT_SETTINGS, checkNow);
    expect(countdown.remainingHours).toBe(2);
    expect(countdown.remainingMinutesPart).toBe(0);
    expect(countdown.isDeadlinePassed).toBe(false);

    dbReopened.close();
  });

  it('Holiday / Leave maintains study streak even when no sessions are clocked in', () => {
    const day1 = new Date(2026, 11, 13, 9, 0, 0).getTime();
    controller.clockIn('Day 1', day1);
    controller.clockOut(day1 + 3 * 3600000);

    const day2 = new Date(2026, 11, 14, 9, 0, 0).getTime();
    controller.clockIn('Day 2', day2);
    controller.clockOut(day2 + 3 * 3600000);

    controller.applyHolidayRange('2026-12-15', '2026-12-15', 'Family Event', day2);

    const day4 = new Date(2026, 11, 16, 9, 0, 0).getTime();
    controller.clockIn('Day 4', day4);
    controller.clockOut(day4 + 3 * 3600000);

    const snap = controller.getDashboardSnapshot(day4 + 4 * 3600000);
    expect(snap.streak.currentStreak).toBe(3);
    expect(snap.streak.longestStreak).toBe(3);

    controller.applyHolidayRange('2026-12-17', '2026-12-17', 'Rest Day', day4);
    const snapHolidayToday = controller.getDashboardSnapshot(
      new Date(2026, 11, 17, 15, 0, 0).getTime()
    );
    expect(snapHolidayToday.streak.todayIsHoliday).toBe(true);
    expect(snapHolidayToday.streak.currentStreak).toBe(3);
  });

  it('Personal Best Daily Record: triggers record broken when today exceeds past maximum', () => {
    const day1 = new Date(2026, 11, 13, 9, 0, 0).getTime();
    controller.clockIn('Day 1', day1);
    controller.clockOut(day1 + 5 * 3600000); // 5h

    const day2 = new Date(2026, 11, 14, 9, 0, 0).getTime();
    controller.clockIn('Day 2', day2);
    controller.clockOut(day2 + 6 * 3600000); // 6h (previous best)

    const day3 = new Date(2026, 11, 15, 9, 0, 0).getTime();
    controller.clockIn('Day 3', day3);

    // At 4h on Day 3 -> not broken yet
    const snapBefore = controller.getDashboardSnapshot(day3 + 4 * 3600000);
    expect(snapBefore.personalRecord.previousBestDayMs).toBe(6 * 3600000);
    expect(snapBefore.personalRecord.previousBestDateKey).toBe('2026-12-14');
    expect(snapBefore.personalRecord.isRecordBrokenToday).toBe(false);

    // At 7h on Day 3 -> record broken!
    const snapAfter = controller.getDashboardSnapshot(day3 + 7 * 3600000);
    expect(snapAfter.personalRecord.isRecordBrokenToday).toBe(true);
  });
});
