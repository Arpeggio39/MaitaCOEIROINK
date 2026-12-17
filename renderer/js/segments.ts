import { defaultParams } from './state.js';
import { PARAM_DEFAULTS } from './constants.js';
import { cloneParams, paramsEqual } from './params.js';
import {
  findRangeAtCursor,
  isSegmentPunctuation,
  sentenceRangesFromText,
  sentencesFromText,
} from './segment-parser.mjs';
import { remapEntriesByStableText } from './prosody-edit-utils.mjs';

export { findRangeAtCursor, isSegmentPunctuation, sentenceRangesFromText, sentencesFromText };

/**
 * @param {import('./state.js').Project} project
 */
export function migrateSentenceParamsForProject(project: any) {
  if (project.sentenceParamsByKey) return;
  project.sentenceParamsByKey = {};
  const ranges = sentenceRangesFromText(project.text || '');
  if (Array.isArray(project.sentenceParams)) {
    for (let i = 0; i < ranges.length; i++) {
      const custom = project.sentenceParams[i];
      if (custom && typeof custom === 'object') {
        project.sentenceParamsByKey[ranges[i].key] = cloneParams(custom);
      }
    }
  }
  delete project.sentenceParams;
}

/**
 * @param {import('./state.js').Project} project
 * @param {import('./state.js').SentenceRange[]} prevRanges
 * @param {import('./state.js').SentenceRange[]} newRanges
 */
export function remapSentenceParams(project: any, prevRanges: any, newRanges: any) {
  const oldMap = Object.fromEntries(prevRanges.map((range: any) => [
    range.key, getSentenceParams(project, range.key),
  ]));
  const remapped = remapEntriesByStableText(oldMap, prevRanges, newRanges);
  for (const range of newRanges) {
    if (!Object.hasOwn(remapped, range.key)) remapped[range.key] = cloneParams(defaultParams);
  }
  project.sentenceParamsByKey = Object.fromEntries(
    Object.entries(remapped).map(([key, params]) => [key, cloneParams(params)]),
  );
}

/**
 * @param {import('./state.js').Project | null} project
 * @param {string} key
 */
export function getSentenceParams(project: any, key: any) {
  if (!project) return cloneParams(PARAM_DEFAULTS);
  const base = cloneParams(project.params);
  const custom = project.sentenceParamsByKey?.[key];
  return custom ? cloneParams(custom) : base;
}

/**
 * @param {import('./state.js').Project | null} project
 * @param {string} key
 */
export function hasCustomSentenceParams(project: any, key: any) {
  const custom = project?.sentenceParamsByKey?.[key];
  return !!custom && !paramsEqual(custom, project.params);
}
