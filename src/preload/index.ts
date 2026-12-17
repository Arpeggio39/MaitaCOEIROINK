const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('maita', {
  videoCapacity: () => ipcRenderer.invoke('video:capacity'),
  beginVideo: (options: any) => ipcRenderer.invoke('video:begin', options),
  writeVideoFrame: (id: any, bytes: any) => ipcRenderer.invoke('video:frame', id, bytes),
  finishVideo: (id: any) => ipcRenderer.invoke('video:finish', id),
  abortVideo: (id: any) => ipcRenderer.invoke('video:abort', id),
  saveCharacterVideo: (buffer: any, options: any) => ipcRenderer.invoke('video:save', buffer, options),
  loadProjects: () => ipcRenderer.invoke('storage:loadProjects'),
  saveProjects: (data: any) => ipcRenderer.invoke('storage:saveProjects', data),
  saveProjectsSync: (data: any) => ipcRenderer.sendSync('storage:saveProjectsSync', data),
  loadAppSettings: () => ipcRenderer.invoke('storage:loadAppSettings'),
  saveAppSettings: (data: any) => ipcRenderer.invoke('storage:saveAppSettings', data),
  saveWavDialog: (defaultName: any) => ipcRenderer.invoke('dialog:saveWav', defaultName),
  selectExportDirectory: (defaultPath: any) => ipcRenderer.invoke('dialog:selectExportDirectory', defaultPath),
  confirmDeleteProject: () => ipcRenderer.invoke('dialog:confirmDeleteProject'),
  loadDefaultDictionary: () => ipcRenderer.invoke('dictionary:defaults'),
  loadDictionary: () => ipcRenderer.invoke('dictionary:load'),
  saveDictionary: (data: any) => ipcRenderer.invoke('dictionary:save', data),
  resolveExportFilePath: (directoryPath: any, defaultName: any, options: any) =>
    ipcRenderer.invoke('fs:resolveExportFilePath', directoryPath, defaultName, options),
  writeWavFile: (filePath: any, arrayBuffer: any) => ipcRenderer.invoke('fs:writeWav', filePath, arrayBuffer),
  writeTextFile: (filePath: any, text: any, encoding: any) => ipcRenderer.invoke('fs:writeText', filePath, text, encoding),
  nativeUndo: () => ipcRenderer.invoke('native:undo'),
  nativeRedo: () => ipcRenderer.invoke('native:redo'),
});
