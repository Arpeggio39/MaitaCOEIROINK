import { EXPORT_SAMPLE_RATE_DEFAULT, SAMPLE_RATE_OPTIONS } from './constants.js';
import { els } from './dom.js';

/**
 * @param {string} url
 * @param {RequestInit} [init]
 * @param {number} [ms]
 */
export function fetchWithTimeout(url: any, init: any = {}, ms = 8000) {
  const timeout = AbortSignal.timeout(ms);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(url, { ...init, signal });
}

export function coerceSampleRate(value: any) {
  const num = Number(value);
  if (Number.isFinite(num) && SAMPLE_RATE_OPTIONS.includes(num)) return num;
  if (!Number.isFinite(num)) return EXPORT_SAMPLE_RATE_DEFAULT;
  let best = EXPORT_SAMPLE_RATE_DEFAULT;
  let bestDist = Infinity;
  for (const r of SAMPLE_RATE_OPTIONS) {
    const d = Math.abs(r - num);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

/**
 * @param {string} s
 */
export function escapeHtml(s: any) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * @param {string} msg
 * @param {number} [ms]
 */
export function showToast(msg: any, ms = 3400) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout((showToast as any)._t);
  (showToast as any)._t = setTimeout(() => {
    els.toast.hidden = true;
  }, ms);
}
