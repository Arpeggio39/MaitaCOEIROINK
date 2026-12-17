import { wavDuration } from './motion-timing.mjs';
import { selectedMotion } from './motion-file.js';
import {
  MAITA_UUID,
  PLAYBACK_SAMPLE_RATE,
} from './constants.js';
import { postCoeiroink } from './coeiroink-api.js';
import { buildSynthesisPayload } from './coeiroink-contract.mjs';
import { els } from './dom.js';
import { snapshotParamsFromControls } from './params.js';
import { segmentParamControls } from './dom.js';
import { getSentenceParams, sentenceRangesFromText } from './segments.js';
import { playbackRangesForSelection } from './segment-parser.mjs';
import {
  buildAdjustedF0ForSynthesis,
  ensureProsodyF0Metadata,
  ensureSegmentProsody,
  getProsodyIntonationEditorMode,
  getSegmentProsody,
  hasProsodyPitchEdits,
  prosodyDetailForApi,
} from './prosody.js';
import { resolveMaitaStyleId } from './engine.js';
import { activeProject, activeSentenceKey } from './state.js';
import * as appState from './state.js';
import { isCoeiroinkRelatedError, showOperationError } from './coeiroink-warning.js';
import { coerceSampleRate, showToast } from './utils.js';
import { exportRangesPipelined, exportRangesConcurrent } from './parallel.mjs';
import { compute } from './compute-pool.js';
import { narrationSegments } from './speech-cues.mjs';
import { saveActiveSegmentParams } from './editor.js';
import { bridge } from './bridge.js';
import { getExportSamplingRate, persistAppSettings } from './settings.js';
import {
  combinedExportFilename,
  segmentExportFilename,
  selectedExportFilename,
  textFilePathForWav,
} from './export-utils.mjs';

/**
 * @param {string} textLine
 * @param {import('./state.js').ParamSet} [paramsOverride]
 * @param {import('./state.js').SegmentProsody | null} [prosodyOverride]
 * @param {number} [outputSamplingRate]
 */
const timingAudioCache = new Map();
let captureTimingAudio: symbol | false = false;
export async function prepareTimingNarration(signal: any, all: any) {
  const capture = Symbol();
  timingAudioCache.clear(); captureTimingAudio = capture;
  try { return await buildPlaybackUtterance(getExportSamplingRate(), signal, { all }); }
  finally { if (captureTimingAudio === capture) captureTimingAudio = false; }
}

export async function synthesizeLine(
  textLine: any,
  paramsOverride: any,
  prosodyOverride: any = null,
  outputSamplingRate = PLAYBACK_SAMPLE_RATE,
  signal?: any,
) {
  signal?.throwIfAborted();
  const styleId = await resolveMaitaStyleId();
  const params = paramsOverride ?? snapshotParamsFromControls(segmentParamControls);
  const applyDetailedPitch =
    prosodyOverride?.detail?.length &&
    getProsodyIntonationEditorMode(prosodyOverride, appState.intonationEditorMode) === 'pitch' &&
    hasProsodyPitchEdits(prosodyOverride);
  const needsGlobalPitch = Number(params.pitchScale) !== 0 || Number(params.intonationScale) !== 1;
  if (applyDetailedPitch || needsGlobalPitch) {
    if (!prosodyOverride?.detail?.length) {
      throw new Error('声の高さ・抑揚を調整するための韻律がありません。「韻律を再取得」を試してください。');
    }
    await ensureProsodyF0Metadata(textLine, prosodyOverride, params.speedScale, signal);
  }
  const detail = prosodyOverride?.detail?.length ? prosodyDetailForApi(prosodyOverride.detail) : [];
  let adjustedF0: any = [];
  if (prosodyOverride && applyDetailedPitch) {
    adjustedF0 = buildAdjustedF0ForSynthesis(prosodyOverride);
    if (!adjustedF0) {
      throw new Error(
        'ピッチ調整を合成に反映できませんでした。文章を選択して「韻律を再取得」を試してください。',
      );
    }
  } else if (needsGlobalPitch) {
    adjustedF0 = prosodyOverride?.baseF0 ? [...prosodyOverride.baseF0] : [];
    if (!adjustedF0.length) {
      throw new Error('声の高さ・抑揚を調整するためのピッチ取得に失敗しました。「韻律を再取得」を試してください。');
    }
  }
  const body = buildSynthesisPayload({
    speakerUuid: MAITA_UUID,
    styleId,
    text: textLine,
    prosodyDetail: detail,
    params,
    outputSamplingRate: coerceSampleRate(outputSamplingRate),
    adjustedF0,
  });
  const capture = captureTimingAudio;
  const cacheKey = JSON.stringify([body, appState.dictionaryEntries]);
  if (timingAudioCache.has(cacheKey)) return timingAudioCache.get(cacheKey).slice(0);
  const res = await postCoeiroink(
    '/v1/synthesis',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'audio/wav' },
      body: JSON.stringify(body),
      signal,
    },
    180000,
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(errText || `HTTP ${res.status}`);
  }
  const buffer = await res.arrayBuffer();
  if (capture && captureTimingAudio === capture) timingAudioCache.set(cacheKey, buffer.slice(0));
  return buffer;
}

export async function buildPlaybackUtterance(outputSamplingRate = PLAYBACK_SAMPLE_RATE, signal: any, { all = false, includeTiming = false }: any = {}) {
  saveActiveSegmentParams();
  const p = activeProject();
  const allRanges = sentenceRangesFromText(els.editor.value);
  const ranges = all ? allRanges : playbackRangesForSelection(allRanges, activeSentenceKey);
  if (ranges.length === 0) {
    throw new Error('読み上げるテキストがありません（句読点・スペース・改行で区切られた部分が必要です）。');
  }
  /** @type {ArrayBuffer[]} */
  const parts: any[] = [];
  const timingParts: any[] = [];
  const result = await exportRangesPipelined(ranges, {
    prepare: async (r: any) => {
      signal?.throwIfAborted();
      const params = getSentenceParams(p, r.key);
      let prosody = getSegmentProsody(p, r.key);
      if (!prosody || prosody.text !== r.text.trim()) {
        await ensureSegmentProsody(p, r.key, r.text);
        signal?.throwIfAborted();
        prosody = getSegmentProsody(p, r.key);
      }
      return synthesizeLine(r.text, params, prosody, outputSamplingRate, signal);
    },
    save: (wav: any, range: any, index: any) => {
      parts[index] = wav;
      if (includeTiming) timingParts[index] = { text: range.text, duration: wavDuration(wav) };
    },
    shouldStopOnError: () => true,
  });
  if (result.failures.length) throw result.failures[0].error;
  signal?.throwIfAborted();
  const buffer = await compute('concat', parts, parts);
  return includeTiming ? { buffer, text: ranges.map((range: any) => range.text).join('、'), segments: narrationSegments(timingParts) } : buffer;
}

export function resizeWaveformCanvas() {
  const canvas = els.waveformCanvas;
  const wrap = canvas.parentElement;
  if (!wrap) return;
  const dpr = window.devicePixelRatio || 1;
  const cssW = wrap.clientWidth;
  const cssH = 22;
  const w = Math.max(1, Math.floor(cssW * dpr));
  const h = Math.max(1, Math.floor(cssH * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function stopWaveformAnimation() {
  if (appState.waveformRaf != null) {
    cancelAnimationFrame(appState.waveformRaf);
    appState.setWaveformRaf(null);
  }
  const ctx = els.waveformCanvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, els.waveformCanvas.width, els.waveformCanvas.height);
}

/**
 * @param {number} t
 */
function drawWaveformFrame(t: any) {
  const canvas = els.waveformCanvas;
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width < 2 || appState.waveformPhases.length === 0) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const n = appState.waveformPhases.length;
  const slot = canvas.width / n;
  const barW = slot * 0.52;
  const mid = canvas.height / 2;
  ctx.fillStyle = 'rgba(232, 72, 142, 0.82)';
  for (let i = 0; i < n; i++) {
    const blend =
      0.28 * Math.sin(t * 0.003 + appState.waveformPhases[i]) +
      0.18 * Math.sin(t * 0.005 + i * 0.5) +
      0.14 * Math.sin(t * 0.008 + i * 0.35);
    const h = Math.max(4 * (window.devicePixelRatio || 1), (0.34 + blend * 0.26) * canvas.height);
    const x = i * slot + (slot - barW) / 2;
    ctx.fillRect(x, mid - h / 2, barW, h);
  }
}

function startWaveformAnimation() {
  resizeWaveformCanvas();
  appState.setWaveformPhases(Array.from({ length: 56 }, () => Math.random() * Math.PI * 2));
  /** @param {number} now */
  function loop(now: any) {
    if (!els.waveformCanvas.classList.contains('is-active')) return;
    drawWaveformFrame(now);
    appState.setWaveformRaf(requestAnimationFrame(loop));
  }
  appState.setWaveformRaf(requestAnimationFrame(loop));
}

function setPlaybackUi(playing: any) {
  els.btnPlay.title = playing ? '停止' : '選択中の部分を再生（未選択時は全文）';
  els.btnPlayIconPlay.classList.toggle('hidden', playing);
  els.btnPlayIconStop.classList.toggle('hidden', !playing);
  els.waveformCanvas.classList.toggle('is-active', playing);
}

function cleanupPlaybackNatural() {
  stopWaveformAnimation();
  setPlaybackUi(false);
  if (appState.currentBlobUrl) {
    URL.revokeObjectURL(appState.currentBlobUrl);
    appState.setCurrentBlobUrl(null);
  }
  appState.setCurrentAudio(null);
}

export function stopPlayback() {
  appState.nextPlaybackGeneration();
  if (appState.currentSynthesisController) {
    appState.currentSynthesisController.abort();
    appState.setCurrentSynthesisController(null);
  }
  stopWaveformAnimation();
  setPlaybackUi(false);
  if (appState.currentAudio) {
    try {
      appState.currentAudio.onended = null;
      appState.currentAudio.pause();
      appState.currentAudio.currentTime = 0;
    } catch (_: any) {
      /* ignore */
    }
    appState.setCurrentAudio(null);
  }
  if (appState.currentBlobUrl) {
    URL.revokeObjectURL(appState.currentBlobUrl);
    appState.setCurrentBlobUrl(null);
  }
}

function isAudioPlaying() {
  return !!(appState.currentAudio && !appState.currentAudio.paused && !appState.currentAudio.ended);
}

export async function togglePlayback() {
  if (isAudioPlaying() || appState.currentSynthesisController) {
    stopPlayback();
    return;
  }
  await playAudio();
}

async function playAudio() {
  stopPlayback();
  const generation = appState.nextPlaybackGeneration();
  const controller = new AbortController();
  appState.setCurrentSynthesisController(controller);
  setPlaybackUi(true);
  try {
    const buf = await buildPlaybackUtterance(PLAYBACK_SAMPLE_RATE, controller.signal);
    if (controller.signal.aborted || appState.playbackGeneration !== generation) return;
    const blob = new Blob([buf], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    appState.setCurrentBlobUrl(url);
    const au = new Audio(url);
    appState.setCurrentAudio(au);
    au.onended = () => {
      if (appState.currentAudio !== au) return;
      cleanupPlaybackNatural();
    };
    await au.play();
    resizeWaveformCanvas();
    setPlaybackUi(true);
    startWaveformAnimation();
  } catch (e: any) {
    stopPlayback();
    if (e?.name !== 'AbortError') showOperationError(e);
  } finally {
    if (appState.currentSynthesisController === controller) {
      appState.setCurrentSynthesisController(null);
    }
  }
}

appState.setCancelPlayback(stopPlayback);

let exportInProgress = false;
let exportFailed = false;

function setExportProgress(message: any, kind = '') {
  if (kind === 'error') exportFailed = true;
  document.getElementById('exportMeter')!.removeAttribute('value');
  els.exportProgress.textContent = message;
  els.exportProgress.hidden = !message;
  els.exportProgress.className = `export-progress${kind ? ` is-${kind}` : ''}`;
}

function exportErrorMessage(error: any) {
  const message = error instanceof Error ? error.message : String(error);
  return message.length > 140 ? `${message.slice(0, 137)}…` : message;
}

function showExportError(error: any) {
  setExportProgress(`書き出しに失敗しました: ${exportErrorMessage(error)}`, 'error');
}

function isLikelyConnectionError(error: any) {
  if (isCoeiroinkRelatedError(error)) return true;
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message : String(error);
  return (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    /fetch failed|failed to fetch|network|econn|timed out|timeout/i.test(message)
  );
}

export function openExportChoiceModal() {
  if (exportInProgress) return;
  if (activeSentenceKey == null && els.btnExportSelected.getAttribute('aria-pressed') === 'true') {
    els.btnExportSelected.setAttribute('aria-pressed', 'false');
    els.btnExportCombined.setAttribute('aria-pressed', 'true');
  }
  els.btnExportSelected.disabled = activeSentenceKey == null;
  setExportProgress('');
  els.exportChoiceModal.classList.remove('hidden');
}

export function closeExportChoiceModal({ force = false }: any = {}) {
  if (exportInProgress && !force) return;
  els.exportChoiceModal.classList.add('hidden');
}

function setExportButtonsDisabled(disabled: any) {
  exportInProgress = disabled;
  document.getElementById('motionOptions')!.disabled = disabled;
  const status = document.getElementById('exportStatusModal')!;
  const close = document.getElementById('btnExportStatusClose')!;
  document.getElementById('btnStartExport')!.disabled = disabled;
  if (disabled) {
    exportFailed = false;
    els.exportChoiceModal.classList.add('hidden');
    status.classList.remove('hidden');
    status.focus();
    document.getElementById('exportStatusTitle')!.textContent = '出力中';
    close.hidden = true;
  } else if (exportFailed) {
    document.getElementById('exportStatusTitle')!.textContent = '出力できませんでした';
    document.getElementById('exportMeter')!.hidden = true;
    close.hidden = false;
    close.focus();
  } else {
    status.classList.add('hidden');
    els.btnExport.focus();
  }
  if (disabled) document.getElementById('exportMeter')!.hidden = false;
  els.btnExportCombined.disabled = disabled;
  document.getElementById('exportIncludeVideo')!.disabled = disabled;
  els.btnExportAll.disabled = disabled;
  els.btnExportSelected.disabled = disabled || activeSentenceKey == null;
  els.btnExportChoiceDismiss.disabled = disabled;
  els.exportChoiceModal.setAttribute('aria-busy', String(disabled));
}

async function resolveSingleExportPath(defaultName: any) {
  return appState.exportDirectoryEnabled && appState.exportDirectory
    ? bridge.resolveExportFilePath(appState.exportDirectory, defaultName, {
        unique: appState.preventExportOverwrite,
        companionText: appState.exportTextFileEnabled,
      })
    : bridge.saveWavDialog(defaultName);
}

export async function exportCombinedAudio() {
  const ranges = sentenceRangesFromText(els.editor.value);
  if (ranges.length === 0) {
    showToast('書き出す文章がありません');
    return;
  }

  setExportButtonsDisabled(true);
  try {
    setExportProgress('保存先を確認しています…');
    await persistAppSettings();
    const p = activeProject();
    if (!p) {
      setExportProgress('');
      return;
    }
    const filePath = await resolveSingleExportPath(combinedExportFilename(p.title));
    if (!filePath) {
      setExportProgress('');
      return;
    }

    saveActiveSegmentParams();
    const parts: any[] = [];
    const timingParts: any[] = [];
    const prepared = await exportRangesPipelined(ranges, {
      prepare: (range: any) => synthesizeRange(p, range),
      save: (buffer: any, range: any, index: any) => {
        parts[index] = buffer;
        timingParts[index] = { text: range.text, duration: wavDuration(buffer) };
      },
      onProgress: ({ current, total }: any) => setExportProgress(`${current}/${total}件目の音声を出力しています…`),
      shouldStopOnError: () => true,
    });
    if (prepared.failures.length) throw prepared.failures[0].error;
    const combined = await compute('concat', parts, parts);
    await writeExportFiles(filePath, combined, els.editor.value, 0, narrationSegments(timingParts));
    closeExportChoiceModal({ force: true });
    const artifactLabel = `${appState.exportTextFileEnabled ? 'WAVとtxt' : 'WAV'}${document.getElementById('exportIncludeVideo')!.checked ? 'とMP4' : ''}を`;
    showToast(`全文を1つの${artifactLabel}書き出しました: ${filePath}`);
  } catch (e: any) {
    showExportError(e);
  } finally {
    setExportButtonsDisabled(false);
  }
}

export async function exportAllAudio() {
  const ranges = sentenceRangesFromText(els.editor.value);
  if (ranges.length === 0) {
    showToast('書き出す文章がありません');
    return;
  }

  setExportButtonsDisabled(true);
  try {
    setExportProgress('保存先を確認しています…');
    await persistAppSettings();
    const directory = appState.exportDirectoryEnabled && appState.exportDirectory
      ? appState.exportDirectory
      : await bridge.selectExportDirectory();
    if (!directory) {
      setExportProgress('');
      return;
    }

    const p = activeProject();
    if (!p) {
      setExportProgress('');
      return;
    }
    saveActiveSegmentParams();
    const videoConcurrency = document.getElementById('exportIncludeVideo')!.checked ? await bridge.videoCapacity() : 1;
    const durations = ranges.map(() => { let resolve: any; const promise = new Promise<number>(done => { resolve = done; }); return { promise, resolve }; });
    const result = await exportRangesConcurrent(ranges, {
      prepare: async (range: any, index: any) => {
        let buf: any, duration = 0;
        try { buf = await synthesizeRange(p, range); duration = wavDuration(buf); }
        finally { durations[index].resolve(duration); }
        const originSeconds = (await Promise.all(durations.slice(0, index).map(item => item.promise))).reduce((sum, value) => sum + value, 0);
        const filePath = await bridge.resolveExportFilePath(
          directory,
          segmentExportFilename(p.title, range),
          {
            unique: appState.preventExportOverwrite,
            companionText: appState.exportTextFileEnabled,
          },
        );
        return { filePath, buf, text: range.text, originSeconds };
      },
      save: async (artifact: any) => {
        await writeExportFiles(artifact.filePath, artifact.buf, artifact.text, artifact.originSeconds);
      },
      onProgress: ({ phase, current, total, savedCount }: any) => {
        if (phase === 'preparing') {
          setExportProgress(`${current}/${total}件目の音声を出力しています…`);
        } else if (phase === 'saved') {
          setExportProgress(`${savedCount}/${total}件を保存しました`);
        }
      },
      shouldStopOnError: (error: any) => isLikelyConnectionError(error),
    }, videoConcurrency);

    if (result.failures.length > 0) {
      const failedNumbers = result.failures
        .slice(0, 5)
        .map((failure) => failure.index + 1)
        .join('、');
      const firstError = result.failures[0].error;
      const skipped = result.skippedCount > 0 ? `、後続${result.skippedCount}件は未処理` : '';
      const summary =
        `${result.savedCount}/${ranges.length}件を保存しました。` +
        `${failedNumbers}件目で失敗${skipped}: ${exportErrorMessage(firstError)}`;
      setExportProgress(summary, 'error');

      return;
    }
    closeExportChoiceModal({ force: true });
    const artifactLabel = `${appState.exportTextFileEnabled ? 'WAVとtxt' : 'WAV'}${document.getElementById('exportIncludeVideo')!.checked ? 'とMP4' : ''}`;
    showToast(`${ranges.length}件の${artifactLabel}を書き出しました: ${directory}`);
  } catch (e: any) {
    showExportError(e);
  } finally {
    setExportButtonsDisabled(false);
  }
}

async function synthesizeRange(project: any, range: any) {
  let prosody = getSegmentProsody(project, range.key);
  if (!prosody || prosody.text !== range.text.trim()) {
    await ensureSegmentProsody(project, range.key, range.text);
    prosody = getSegmentProsody(project, range.key);
  }
  const params = getSentenceParams(project, range.key);
  return synthesizeLine(range.text, params, prosody, getExportSamplingRate());
}

export async function exportSelectedAudio() {
  if (activeSentenceKey == null) {
    showToast('書き出す文章を選択してください');
    return;
  }

  saveActiveSegmentParams();
  const p = activeProject();
  if (!p) return;

  const range = sentenceRangesFromText(els.editor.value).find((r) => r.key === activeSentenceKey);
  if (!range) {
    showToast('選択した文章が見つかりません');
    return;
  }

  setExportButtonsDisabled(true);
  try {
    setExportProgress('音声を出力しています…');
    await persistAppSettings();
    const buf = await synthesizeRange(p, range);
    const defaultName = selectedExportFilename(p.title, range);
    const filePath = await resolveSingleExportPath(defaultName);
    if (!filePath) {
      setExportProgress('');
      return;
    }
    await writeExportFiles(filePath, buf, range.text);
    closeExportChoiceModal({ force: true });
    const artifactLabel = `${appState.exportTextFileEnabled ? 'WAVとtxt' : 'WAV'}${document.getElementById('exportIncludeVideo')!.checked ? 'とMP4' : ''}を`;
    showToast(`${artifactLabel}書き出しました: ${filePath}`);
  } catch (e: any) {
    showExportError(e);
  } finally {
    setExportButtonsDisabled(false);
  }
}

async function writeExportFiles(filePath: any, buffer: any, text: any, originSeconds = 0, segments: any[] = []) {
  // WAVをかんしくんが検知する時点で同名txtが読めるよう、txtを先に書く。
  if (appState.exportTextFileEnabled) {
    await bridge.writeTextFile(
      textFilePathForWav(filePath),
      text.trim(),
      appState.exportTextEncoding,
    );
  }
  await bridge.writeWavFile(filePath, buffer);
  if (document.getElementById('exportIncludeVideo')!.checked) {
    setExportProgress('音声は保存済みです。マイタの動画を作成しています…');
    const { exportNarrationVideo } = await import('./character-video-host.js');
    try {
      const motion = selectedMotion();
      await exportNarrationVideo(buffer, filePath, motion ? { ...motion, originSeconds } : null, {
        text, segments, enabled: document.getElementById('videoExpressions')!.checked,
      });
    } catch (error: any) {
      const failure = new Error(`WAVは保存済みですが、動画を保存できませんでした: ${error.message}`);
      failure.name = error.name;
      throw failure;
    }
  }
}
