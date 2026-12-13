import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  powerMonitor,
  shell,
  Tray,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { formatDurationMs } from '../src/engines/countdown';
import { MissionDatabase } from '../src/engines/database';
import { MissionController } from '../src/engines/missionController';
import { AppSettings, NonStudyCategoryKey, RewardItem } from '../src/shared/types';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let db: MissionDatabase;
let controller: MissionController;
let heartbeatTimer: NodeJS.Timeout | null = null;

function createTrayPngBuffer(): Buffer {
  const width = 32;
  const height = 32;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4;
      const dx = x - 15.5;
      const dy = y - 15.5;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= 14.5) {
        if (dist >= 10.5 && dist <= 13.5) {
          // Lavender ring (#9D8DF1)
          raw[idx] = 157;
          raw[idx + 1] = 141;
          raw[idx + 2] = 241;
          raw[idx + 3] = 255;
        } else if (dist <= 4.5) {
          // Bright violet core (#C4B5FD)
          raw[idx] = 196;
          raw[idx + 1] = 181;
          raw[idx + 2] = 253;
          raw[idx + 3] = 255;
        } else {
          // Deep charcoal fill (#11131A)
          raw[idx] = 17;
          raw[idx + 1] = 19;
          raw[idx + 2] = 26;
          raw[idx + 3] = 255;
        }
      } else {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
      }
    }
  }

  function crc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function chunk(type: string, data: Buffer): Buffer {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function broadcastState(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('mission:stateChanged', controller.getDashboardSnapshot());
  }
  updateTray();
}

function updateTray(): void {
  if (!tray) return;
  const active = controller.getActiveSession();
  const statusLabel =
    active.status === 'RUNNING'
      ? `Studying · ${formatDurationMs(active.elapsedMs)}`
      : active.status === 'PAUSED'
        ? `Paused · ${formatDurationMs(active.elapsedMs)}`
        : 'Idle · Ready to Clock In';

  tray.setToolTip(`Mission 23 May 2027 — ${statusLabel}`);

  const menu = Menu.buildFromTemplate([
    { label: 'Mission 23 May 2027', enabled: false },
    { label: statusLabel, enabled: false },
    { type: 'separator' },
    {
      label: 'Open Mission Control',
      click: () => showMainWindow(),
    },
    ...(active.status === 'IDLE'
      ? [
          {
            label: 'Clock In — Start Study',
            click: () => {
              controller.clockIn('');
              broadcastState();
            },
          },
        ]
      : active.status === 'RUNNING'
        ? [
            {
              label: 'Pause Session',
              click: () => {
                controller.pauseSession();
                broadcastState();
              },
            },
            {
              label: 'Clock Out — Stop Study',
              click: () => {
                controller.clockOut();
                broadcastState();
              },
            },
          ]
        : [
            {
              label: 'Resume Session',
              click: () => {
                controller.resumeSession();
                broadcastState();
              },
            },
            {
              label: 'Clock Out — Stop Study',
              click: () => {
                controller.clockOut();
                broadcastState();
              },
            },
          ]),
    { type: 'separator' },
    {
      label: 'Quit Application',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
}

function showMainWindow(): void {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0B0D12',
    title: 'Mission 23 May 2027 — UPSC CSE Focus System',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', '..', 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  const indexPath = path.join(__dirname, '..', '..', '..', 'dist', 'index.html');
  mainWindow.loadFile(indexPath);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Closing the window minimizes to system tray instead of terminating
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('mission:getSnapshot', () => controller.getDashboardSnapshot());

  ipcMain.handle('mission:clockIn', (_e, note: string) => {
    const res = controller.clockIn(note || '');
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:pause', () => {
    const res = controller.pauseSession();
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:resume', () => {
    const res = controller.resumeSession();
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:clockOut', () => {
    const res = controller.clockOut();
    const settings = db.getSettings();
    if (settings.notificationsEnabled && Notification.isSupported()) {
      if (res.newlyUnlockedCards.length > 0) {
        new Notification({
          title: 'Scratch Card Unlocked!',
          body: `You completed ${res.newlyUnlockedCards[0].requiredHours} focused study hours. Open Rewards to scratch your card.`,
        }).show();
      } else if (res.newlyEarnedBadges.length > 0) {
        new Notification({
          title: `Badge Earned: ${res.newlyEarnedBadges[0].name}`,
          body: res.newlyEarnedBadges[0].description,
        }).show();
      }
    }
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:updateNote', (_e, note: string) => {
    const res = controller.updateActiveNote(note || '');
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:dismissRecovery', () => {
    const res = controller.dismissRecoveryBanner();
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:saveSettings', (_e, settings: AppSettings) => {
    const res = controller.saveSettings(settings);
    broadcastState();
    return res;
  });

  ipcMain.handle(
    'mission:logNonStudyUnused',
    (_e, categoryKey: NonStudyCategoryKey, actualMinutes: number, note: string) => {
      const res = controller.logAndCreditNonStudyUnused(categoryKey, actualMinutes, note || '');
      broadcastState();
      return res;
    }
  );

  ipcMain.handle('mission:transferToStudy', (_e, minutes: number, note: string) => {
    const res = controller.transferTimeBankToStudy(minutes, note || '');
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:getTimeBankTransactions', (_e, limit = 100) =>
    controller.getTimeBankTransactions(limit)
  );

  ipcMain.handle('mission:getSessions', () => controller.getSessions());

  ipcMain.handle(
    'mission:correctSession',
    (
      _e,
      sessionId: string,
      newStartedAtMs: number,
      newEndedAtMs: number,
      newTotalPausedMs: number,
      reason: string
    ) => {
      const res = controller.correctSession(
        sessionId,
        newStartedAtMs,
        newEndedAtMs,
        newTotalPausedMs,
        reason
      );
      broadcastState();
      return res;
    }
  );

  ipcMain.handle('mission:getAuditLog', () => controller.getAuditLog());

  ipcMain.handle('mission:getRewards', () => controller.getRewards());
  ipcMain.handle('mission:saveReward', (_e, reward: RewardItem) => controller.saveReward(reward));
  ipcMain.handle('mission:deleteCustomReward', (_e, id: string) => controller.deleteCustomReward(id));

  ipcMain.handle('mission:getScratchCards', () => controller.getScratchCards());
  ipcMain.handle('mission:scratchCard', (_e, cardId: string) => {
    const res = controller.scratchCard(cardId);
    broadcastState();
    return res;
  });
  ipcMain.handle('mission:redeemCard', (_e, cardId: string) => {
    const res = controller.redeemCard(cardId);
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:getEarnedBadges', () => controller.getEarnedBadges());

  ipcMain.handle(
    'mission:startNonStudyBreak',
    (_e, categoryKey: NonStudyCategoryKey, note: string) => {
      const res = controller.startNonStudyBreak(categoryKey, note || '');
      broadcastState();
      return res;
    }
  );

  ipcMain.handle('mission:stopNonStudyBreak', () => {
    const res = controller.stopNonStudyBreak();
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:startSleep', () => {
    const res = controller.startSleep();
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:wakeUpAndLogSleep', (_e, creditUnused: boolean) => {
    const res = controller.wakeUpAndLogSleep(creditUnused);
    broadcastState();
    return res;
  });

  ipcMain.handle('mission:cancelSleep', () => {
    const res = controller.cancelSleep();
    broadcastState();
    return res;
  });

  ipcMain.handle(
    'mission:applyHolidayRange',
    (_e, startDateKey: string, endDateKey: string, reason: string) => {
      const res = controller.applyHolidayRange(startDateKey, endDateKey, reason);
      broadcastState();
      return res;
    }
  );

  ipcMain.handle('mission:removeHoliday', (_e, dateKey: string) => {
    controller.removeHoliday(dateKey);
    broadcastState();
  });

  ipcMain.handle('mission:resetAllData', () => {
    controller.resetAllData();
    broadcastState();
  });

  ipcMain.handle('mission:exportBackup', async () => {
    if (!mainWindow) return { canceled: true };
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Backup Mission 23 May 2027 Database',
      defaultPath: `mission-2027-backup-${new Date().toISOString().slice(0, 10)}.sqlite`,
      filters: [{ name: 'SQLite Database', extensions: ['sqlite', 'db'] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    const bin = db.exportDatabaseBinary();
    fs.writeFileSync(result.filePath, Buffer.from(bin));
    return { canceled: false, filePath: result.filePath };
  });

  ipcMain.handle('mission:importBackup', async () => {
    if (!mainWindow) return { canceled: true };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Restore Mission 23 May 2027 Backup',
      properties: ['openFile'],
      filters: [{ name: 'SQLite Database', extensions: ['sqlite', 'db'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };
    const buf = fs.readFileSync(result.filePaths[0]);
    await db.importDatabaseBinary(new Uint8Array(buf));
    controller.recoverOnStartup();
    broadcastState();
    return { canceled: false, filePath: result.filePaths[0] };
  });

  ipcMain.handle('mission:exportHistoryCsv', async () => {
    if (!mainWindow) return { canceled: true };
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Study Session History (CSV)',
      defaultPath: `upsc-study-history-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV File', extensions: ['csv'] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    const sessions = controller.getSessions();
    const header = 'ID,Date,ClockIn,ClockOut,PausedMinutes,FocusedMinutes,Corrected,Note\n';
    const rows = sessions
      .map((s) => {
        const cin = new Date(s.startedAtMs).toISOString();
        const cout = new Date(s.endedAtMs).toISOString();
        const pausedMin = Math.round(s.totalPausedMs / 60000);
        const focusedMin = Math.round(s.durationMs / 60000);
        const safeNote = `"${(s.note || '').replace(/"/g, '""')}"`;
        return `${s.id},${s.dateKey},${cin},${cout},${pausedMin},${focusedMin},${s.isCorrected},${safeNote}`;
      })
      .join('\n');
    fs.writeFileSync(result.filePath, header + rows, 'utf8');
    return { canceled: false, filePath: result.filePath };
  });

  ipcMain.handle('app:minimizeToTray', () => {
    mainWindow?.hide();
  });

  ipcMain.handle('app:quit', () => {
    isQuitting = true;
    app.quit();
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(async () => {
    const dbPath = path.join(app.getPath('userData'), 'mission_2027.sqlite');
    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
    db = new MissionDatabase(dbPath, wasmPath);
    await db.init();

    controller = new MissionController(db);
    controller.recoverOnStartup();

    const trayIcon = nativeImage.createFromBuffer(createTrayPngBuffer());
    tray = new Tray(trayIcon);
    tray.on('double-click', () => showMainWindow());
    updateTray();

    registerIpcHandlers();
    createWindow();

    // Persist heartbeat & refresh tray every 10 seconds while running
    heartbeatTimer = setInterval(() => {
      const active = controller.getActiveSession();
      if (active.status !== 'IDLE') {
        controller.heartbeat();
        updateTray();
      }
    }, 10000);

    powerMonitor.on('suspend', () => {
      controller.onSystemSuspend();
      broadcastState();
    });

    powerMonitor.on('resume', () => {
      broadcastState();
    });

    app.on('activate', () => {
      showMainWindow();
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (controller) {
      controller.heartbeat();
    }
    if (db) {
      db.persist();
      db.close();
    }
  });

  app.on('window-all-closed', () => {
    // Keep alive in system tray unless explicitly quitting
    if (isQuitting && process.platform !== 'darwin') {
      app.quit();
    }
  });
}
