const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('missionAPI', {
  getSnapshot: () => ipcRenderer.invoke('mission:getSnapshot'),
  clockIn: (note) => ipcRenderer.invoke('mission:clockIn', note),
  pauseSession: () => ipcRenderer.invoke('mission:pause'),
  resumeSession: () => ipcRenderer.invoke('mission:resume'),
  clockOut: () => ipcRenderer.invoke('mission:clockOut'),
  updateActiveNote: (note) => ipcRenderer.invoke('mission:updateNote', note),
  dismissRecoveryBanner: () => ipcRenderer.invoke('mission:dismissRecovery'),

  saveSettings: (settings) => ipcRenderer.invoke('mission:saveSettings', settings),

  saveBreakLog: (fromMs, toMs, segments) =>
    ipcRenderer.invoke('mission:saveBreakLog', fromMs, toMs, segments),
  getBreakLogs: (limit) => ipcRenderer.invoke('mission:getBreakLogs', limit),

  getSessions: () => ipcRenderer.invoke('mission:getSessions'),
  correctSession: (sessionId, newStartedAtMs, newEndedAtMs, newTotalPausedMs, reason) =>
    ipcRenderer.invoke(
      'mission:correctSession',
      sessionId,
      newStartedAtMs,
      newEndedAtMs,
      newTotalPausedMs,
      reason
    ),
  getAuditLog: () => ipcRenderer.invoke('mission:getAuditLog'),

  getRewards: () => ipcRenderer.invoke('mission:getRewards'),
  saveReward: (reward) => ipcRenderer.invoke('mission:saveReward', reward),
  deleteCustomReward: (id) => ipcRenderer.invoke('mission:deleteCustomReward', id),

  getScratchCards: () => ipcRenderer.invoke('mission:getScratchCards'),
  scratchCard: (cardId) => ipcRenderer.invoke('mission:scratchCard', cardId),
  redeemCard: (cardId) => ipcRenderer.invoke('mission:redeemCard', cardId),

  getEarnedBadges: () => ipcRenderer.invoke('mission:getEarnedBadges'),

  applyHolidayRange: (startDateKey, endDateKey, reason) =>
    ipcRenderer.invoke('mission:applyHolidayRange', startDateKey, endDateKey, reason),
  removeHoliday: (dateKey) => ipcRenderer.invoke('mission:removeHoliday', dateKey),
  resetAllData: () => ipcRenderer.invoke('mission:resetAllData'),

  exportBackup: () => ipcRenderer.invoke('mission:exportBackup'),
  importBackup: () => ipcRenderer.invoke('mission:importBackup'),
  exportHistoryCsv: () => ipcRenderer.invoke('mission:exportHistoryCsv'),

  minimizeToTray: () => ipcRenderer.invoke('app:minimizeToTray'),
  quitApp: () => ipcRenderer.invoke('app:quit'),

  onStateChanged: (callback) => {
    const handler = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('mission:stateChanged', handler);
    return () => ipcRenderer.removeListener('mission:stateChanged', handler);
  },
});
