const fs = require('node:fs/promises');
const path = require('node:path');
const { ipcMain } = require('electron');
const { encodeText, resolveExportFilePath } = require('../export-files');

function registerFsIpc() {
  ipcMain.handle('fs:resolveExportFilePath', (_e: any, directoryPath: any, defaultName: any, options: any = {}) => {
    return resolveExportFilePath(directoryPath, defaultName, options);
  });

  ipcMain.handle('fs:writeWav', async (_e: any, filePath: any, buffer: any) => {
    let data: any;
    if (Buffer.isBuffer(buffer)) {
      data = buffer;
    } else if (buffer instanceof ArrayBuffer) {
      data = Buffer.from(buffer);
    } else if (ArrayBuffer.isView(buffer)) {
      data = Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    } else {
      data = Buffer.from(buffer);
    }
    await fs.writeFile(filePath, data);
    return true;
  });

  ipcMain.handle('fs:writeText', async (_e: any, filePath: any, text: any, encoding = 'utf8') => {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, encodeText(text, encoding));
    return true;
  });
}

module.exports = { registerFsIpc };
