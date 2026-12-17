const { ipcMain, BrowserWindow } = require('electron');

function registerNativeIpc() {
  ipcMain.handle('native:undo', (event: any) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.webContents.undo();
  });

  ipcMain.handle('native:redo', (event: any) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.webContents.redo();
  });
}

module.exports = { registerNativeIpc };
