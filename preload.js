const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  setAlwaysOnTop: (flag) => ipcRenderer.send('set-always-on-top', flag),
  sendNotification: (title, body) => ipcRenderer.send('send-notification', { title, body }),
  updateTray: (title) => ipcRenderer.send('update-tray-title', title),
});
