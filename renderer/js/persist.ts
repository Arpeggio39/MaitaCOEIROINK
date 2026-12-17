import { bridge } from './bridge.js';
import { defaultParams, activeId, projects, saveTimer, setSaveTimer } from './state.js';

/** @type {(() => void) | null} */
let syncUiBeforeSave: any = null;

export function setSyncUiBeforeSave(fn: any) {
  syncUiBeforeSave = fn;
}

export function schedulePersist() {
  clearTimeout(saveTimer);
  setSaveTimer(setTimeout(() => void persistProjects(), 320));
}

export async function persistProjects() {
  clearTimeout(saveTimer);
  setSaveTimer(null);
  syncUiBeforeSave?.();
  await bridge.saveProjects({ projects, activeId, defaultParams });
}

export function flushProjectsSync() {
  clearTimeout(saveTimer);
  setSaveTimer(null);
  syncUiBeforeSave?.();
  bridge.saveProjectsSync({ projects, activeId, defaultParams });
}
