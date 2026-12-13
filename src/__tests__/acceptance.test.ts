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

    // Protect against duplicate clock-in
    expect(() => controller.clockIn('Duplicate', t0 + 1000)).toThrow();

    // Simulate 10 minutes passing while minimized/hidden
    const t10m = t0 + 10 * 60 * 1000;
    const active = controller.getActiveSession(t10m);
    expect(active.status).toBe('RUNNING');
    expect(active.elapsedMs).toBe(600000);

    // Pause for 2 minutes, then resume and clock out 5 minutes later
    controller.pauseSession(t10m);
    const tResume = t10m + 2 * 60 * 1000;
    controller.resumeSession(tResume);
    const tOut = tResume + 5 * 60 * 1000;
    const res = controller.clockOut(tOut);

    expect(res.session.durationMs).toBe(15 * 60 * 1000); // 10m + 5m, excluding 2m pause
    expect(res.session.totalPausedMs).toBe(2 * 60 * 1000);
  });

  it('TEST 2 & 3: Recovers active session after restart/crash and pauses on system suspend', async () => {
    const t0 = new Date(2026, 11, 13, 14, 0, 0).getTime();
    controller.clockIn('Economy', t0);
    db.close();

    // Reopen database as if app restarted after crash
    const db2 = new MissionDatabase(dbPath);
    await db2.init();
    const ctrl2 = new MissionController(db2);
    const recovered = ctrl2.recoverOnStartup(t0 + 180000); // 3 min later

    expect(recovered.status).toBe('RUNNING');
    expect(recovered.recoveryReason).toBe('CRASH_RECOVERY');
    expect(recovered.elapsedMs).toBe(180000);

    // System sleep at +5 min should auto-pause and NOT count sleep duration
    const suspended = ctrl2.onSystemSuspend(t0 + 300000);
    expect(suspended.status).toBe('PAUSED');
    expect(suspended.recoveryReason).toBe('SYSTEM_SLEEP');
    expect(ctrl2.getActiveSession(t0 + 3600000).elapsedMs).toBe(300000); // Still 5 min after 1h sleep

    db2.close();
  });

  it('TEST 4 & 5: Unlocks exactly 1 scratch card at 112h and a second card at 224h without auto-redeeming', () => {
    expect(DEFAULT_REWARDS.length).toBeGreaterThanOrEqual(40);

    const base = new Date(2026, 11, 13, 6, 0, 0).getTime();
    // Complete 112 hours across 8 sessions of 14 hours each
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

    // Cannot redeem before scratching
    expect(() => controller.redeemCard(cards1[0].id)).toThrow();

    // Scratch & redeem card 1
    const scratched = controller.scratchCard(cards1[0].id, base + 9 * 86400000);
    expect(scratched?.scratchedAtMs).not.toBeNull();
    expect(scratched?.redeemedAtMs).toBeNull();
    const redeemed = controller.redeemCard(cards1[0].id, base + 9 * 86400000 + 5000);
    expect(redeemed?.redeemedAtMs).not.toBeNull();

    // Complete another 112 hours (total 224h)
    for (let i = 8; i < 16; i++) {
      const start = base + i * 86400000;
      controller.clockIn(`Block ${i + 1}`, start);
      controller.clockOut(start + 14 * 3600000);
    }

    const cards2 = controller.getScratchCards();
    expect(cards2).toHaveLength(2);
    expect(cards2.map((c) => c.milestoneNumber).sort()).toEqual([1, 2]);
  });

  it('TEST 6 & 7: Flexible Time Bank credits unused non-study hours and transfers to study with full audit', () => {
    const now = new Date(2026, 11, 13, 8, 0, 0).getTime();

    // Default sleep is 7h (420m). Log 5h (300m) -> 2h (120m) credited
    const creditRes = controller.logAndCreditNonStudyUnused('sleep', 300, 'Woke early', now);
    expect(creditRes.creditedMinutes).toBe(120);
    expect(creditRes.newBalanceMinutes).toBe(120);
    expect(creditRes.healthWarning).toBeTruthy();

    // Re-logging 5h should not double-credit imaginary hours
    const creditAgain = controller.logAndCreditNonStudyUnused('sleep', 300, '', now + 1000);
    expect(creditAgain.creditedMinutes).toBe(0);
    expect(creditAgain.newBalanceMinutes).toBe(120);

    // Cannot transfer more than available balance
    expect(() => controller.transferTimeBankToStudy(180, 'Too much', now + 2000)).toThrow();

    // Transfer 120m to study allocation
    const tx = controller.transferTimeBankToStudy(120, 'Extra Ethics block', now + 3000);
    expect(tx.balanceAfterMinutes).toBe(0);

    const snap = controller.getDashboardSnapshot(now + 4000);
    expect(snap.timeBank.timeBankBalanceMinutes).toBe(0);
    expect(snap.timeBank.additionalStudyFromBankMinutes).toBe(120);
    expect(snap.timeBank.totalAdditionalStudyObtainedMinutes).toBe(120);
    expect(controller.getTimeBankTransactions()).toHaveLength(2);
  });

  it('TEST 8: Completing 7 consecutive qualifying days unlocks First Discipline Badge', () => {
    const base = new Date(2026, 11, 13, 9, 0, 0).getTime();
    let unlockedNames: string[] = [];

    for (let day = 0; day < 7; day++) {
      const start = base + day * 86400000;
      controller.clockIn(`Day ${day + 1}`, start);
      // 3 hours per day >= 2h default threshold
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

    // Manual correction must create audit log entry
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

    // TEST 10: Countdown accuracy to 2027-05-20T23:59:59 local time
    const checkNow = parseLocalDateTimeMs('2027-05-20T21:59:59');
    const countdown = computeExamCountdown(DEFAULT_SETTINGS, checkNow);
    expect(countdown.remainingHours).toBe(2);
    expect(countdown.remainingMinutesPart).toBe(0);
    expect(countdown.isDeadlinePassed).toBe(false);

    dbReopened.close();
  });

  it('Break Timer & Shutdown-Safe Sleep Tracker accurately log non-study usage across restarts', async () => {
    const t0 = new Date(2026, 11, 13, 12, 0, 0).getTime();

    // 1. Non-study break timer for Meals (allocated 105m)
    controller.startNonStudyBreak('meals', 'Lunch', t0);
    const stopRes = controller.stopNonStudyBreak(t0 + 45 * 60000);
    expect(stopRes.loggedMinutes).toBe(45);
    expect(stopRes.totalActualMinutesToday).toBe(45);

    // 2. Shutdown-safe sleep tracker: start sleep, close DB (simulating laptop shutdown), reopen next morning
    const bedAt = new Date(2026, 11, 13, 23, 0, 0).getTime();
    controller.startSleep(bedAt);
    db.close();

    const dbMorning = new MissionDatabase(dbPath);
    await dbMorning.init();
    const ctrlMorning = new MissionController(dbMorning);
    expect(ctrlMorning.getSleepState().isSleeping).toBe(true);

    // Wake up 6 hours later (allocated 7h -> 1h unused credited)
    const wakeAt = bedAt + 6 * 3600000;
    const wakeRes = ctrlMorning.wakeUpAndLogSleep(true, wakeAt);
    expect(wakeRes.sleptMinutes).toBe(360);
    expect(wakeRes.creditResult.creditedMinutes).toBe(60);
    expect(ctrlMorning.getSleepState().isSleeping).toBe(false);

    dbMorning.close();
  });

  it('Holiday / Leave maintains study streak even when no sessions are clocked in', () => {
    // Day 1 & Day 2: study 3h each -> streak = 2
    const day1 = new Date(2026, 11, 13, 9, 0, 0).getTime();
    controller.clockIn('Day 1', day1);
    controller.clockOut(day1 + 3 * 3600000);

    const day2 = new Date(2026, 11, 14, 9, 0, 0).getTime();
    controller.clockIn('Day 2', day2);
    controller.clockOut(day2 + 3 * 3600000);

    // Day 3 (2026-12-15): Apply for Holiday — no study clocked in
    controller.applyHolidayRange('2026-12-15', '2026-12-15', 'Family Event', day2);

    // Day 4 (2026-12-16): Study 3h -> streak should be 3 (maintained across Day 3 holiday)
    const day4 = new Date(2026, 11, 16, 9, 0, 0).getTime();
    controller.clockIn('Day 4', day4);
    controller.clockOut(day4 + 3 * 3600000);

    const snap = controller.getDashboardSnapshot(day4 + 4 * 3600000);
    expect(snap.streak.currentStreak).toBe(3);
    expect(snap.streak.longestStreak).toBe(3);

    // Also verify if today itself is a holiday (Day 5: 2026-12-17), streak stays 3
    controller.applyHolidayRange('2026-12-17', '2026-12-17', 'Rest Day', day4);
    const snapHolidayToday = controller.getDashboardSnapshot(
      new Date(2026, 11, 17, 15, 0, 0).getTime()
    );
    expect(snapHolidayToday.streak.todayIsHoliday).toBe(true);
    expect(snapHolidayToday.streak.currentStreak).toBe(3);
  });
});
