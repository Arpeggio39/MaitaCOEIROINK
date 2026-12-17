import { cloneParams } from './params.js';
import { EXPORT_SAMPLE_RATE_DEFAULT } from './constants.js';
import {
  INTONATION_EDITOR_MODE_DEFAULT,
  normalizeIntonationEditorMode,
} from './prosody-edit-utils.mjs';

export type ParamSet = Record<string, number | string>;
export type SentenceRange = { key: string; start: number; end: number; text: string; index: number };
export type SegmentMora = { phoneme: string; hira: string; accent: number; pitch?: number };
export type MoraWavRange = { start: number; end: number };
export type SegmentProsody = {
  text: string;
  detail: SegmentMora[][];
  baseF0?: number[];
  baselinePitch?: number[];
  moraWavRanges?: MoraWavRange[];
  f0TotalSamples?: number;
  f0SpeedScale?: number;
  pitchEditedByUser?: boolean;
  intonationEditorMode?: 'accent' | 'pitch';
};
export type Project = {
  id: string;
  title: string;
  text: string;
  titleEdited?: boolean;
  params: ParamSet;
  sentenceParamsByKey?: Record<string, ParamSet>;
  sentenceProsodyByKey?: Record<string, SegmentProsody>;
  updatedAt: string;
};

export let defaultParams = cloneParams();
export function setDefaultParams(params?: any) {
  defaultParams = cloneParams(params);
}

/** @type {Project[]} */
export let projects: any[] = [];
/** @type {string | null} */
export let activeId: any = null;
/** @type {string | null} */
export let activeSentenceKey: any = null;
/** @type {SentenceRange[]} */
export const lastSentenceRanges: any[] = [];
/** @type {ReturnType<typeof setTimeout> | null} */
export let saveTimer: any = null;
/** @type {ReturnType<typeof setTimeout> | null} */
export let prosodyScheduleTimer: any = null;
/** @type {Map<string, number>} */
export const prosodyFetchGeneration = new Map();
/** @type {Set<string>} */
export const prosodyFetchInFlight = new Set();
/** @type {Map<string, Promise<void>>} */
export const prosodyFetchPromises = new Map();

/** @type {{ word: string, yomi: string, accent: number }[]} */
export let dictionaryEntries: any[] = [];

/** @type {number} */
export let exportSamplingRate = EXPORT_SAMPLE_RATE_DEFAULT;
/** @type {string} */
export let exportDirectory = '';
/** @type {boolean} */
export let exportDirectoryEnabled = false;
/** @type {boolean} */
export let preventExportOverwrite = false;
/** @type {boolean} */
export let exportTextFileEnabled = false;
/** @type {'utf8' | 'shift_jis'} */
export let exportTextEncoding = 'utf8';
/** @type {'accent' | 'pitch'} */
export let intonationEditorMode = INTONATION_EDITOR_MODE_DEFAULT;

/** 琵音マイタの API styleId */
/** @type {number | null} */
export let maitaStyleId: any = null;

/** @type {HTMLAudioElement | null} */
export let currentAudio: any = null;
/** @type {string | null} */
export let currentBlobUrl: any = null;
/** @type {number | null} */
export let waveformRaf: any = null;
/** @type {number[]} */
export let waveformPhases: any[] = [];
/** @type {AbortController | null} */
export let currentSynthesisController: any = null;
/** @type {number} */
export let playbackGeneration = 0;
/** @type {(() => void) | null} */
export let cancelPlayback: any = null;

/** UI 更新コールバック（循環 import 回避） */
/** @type {(() => void) | null} */
export let refreshIntonationUi: any = null;

export function activeProject() {
  return projects.find((p) => p.id === activeId) || null;
}

export function setProjects(list: any) {
  projects = list;
}

export function setActiveId(id: any) {
  activeId = id;
}

export function setActiveSentenceKey(key: any) {
  activeSentenceKey = key;
}

export function setSaveTimer(timer: any) {
  saveTimer = timer;
}

export function setProsodyScheduleTimer(timer: any) {
  prosodyScheduleTimer = timer;
}

export function setDictionaryEntries(entries: any) {
  dictionaryEntries = entries;
}

export function setExportSamplingRate(rate: any) {
  exportSamplingRate = rate;
}

export function setExportDirectory(directory: any) {
  exportDirectory = String(directory || '');
}

export function setExportDirectoryEnabled(enabled: any) {
  exportDirectoryEnabled = Boolean(enabled);
}

export function setPreventExportOverwrite(enabled: any) {
  preventExportOverwrite = Boolean(enabled);
}

export function setExportTextFileEnabled(enabled: any) {
  exportTextFileEnabled = Boolean(enabled);
}

export function setExportTextEncoding(encoding: any) {
  exportTextEncoding = encoding === 'shift_jis' ? 'shift_jis' : 'utf8';
}

export function setIntonationEditorMode(mode: any) {
  intonationEditorMode = normalizeIntonationEditorMode(mode);
}

export function setMaitaStyleId(styleId: any) {
  maitaStyleId = styleId;
}

export function setCurrentAudio(audio: any) {
  currentAudio = audio;
}

export function setCurrentBlobUrl(url: any) {
  currentBlobUrl = url;
}

export function setWaveformRaf(raf: any) {
  waveformRaf = raf;
}

export function setWaveformPhases(phases: any) {
  waveformPhases = phases;
}

export function setCurrentSynthesisController(controller: any) {
  currentSynthesisController = controller;
}

export function nextPlaybackGeneration() {
  playbackGeneration += 1;
  return playbackGeneration;
}

export function setCancelPlayback(fn: any) {
  cancelPlayback = fn;
}

export function setRefreshIntonationUi(fn: any) {
  refreshIntonationUi = fn;
}
