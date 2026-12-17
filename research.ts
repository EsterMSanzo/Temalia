import type { Analysis, AnalisisTematico, AudioRange } from './src/types.ts';

export const promptVersion = '1.3.2';
export class InvalidAnalysis extends Error {
  constructor() {
    super('El análisis está incompleto o tiene un formato incorrecto. Se conserva el análisis anterior.');
  }
}

const text = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
const strings = (value: unknown) => Array.isArray(value) && value.every(text);
const bounded = (value: number, min: number) => Number.isFinite(value) && value >= min && value <= 1;

export function validateAnalysis(value: unknown, audio: boolean): asserts value is Analysis {
  const a = value as Analysis;
  if (!a || !text(a.summary) || !text(a.language) || !text(a.originalLanguage) ||
      !Array.isArray(a.analisis_tematico) ||
      !a.analisis_tematico.every(group => text(group?.tema) && strings(group.citas_textuales) && group.citas_textuales.length) ||
      !strings(a.insights) || !strings(a.keywords) ||
      !Array.isArray(a.topQuotes) || !a.topQuotes.every(q => text(q?.text) && typeof q.context === 'string') ||
      !text(a.sentiment?.label) || !bounded(a.sentiment.score, -1) || !bounded(a.sentiment.subjectivity, 0) ||
      !Number.isSafeInteger(a.stats?.wordCount) || a.stats.wordCount < 0 || !text(a.stats.complexity) ||
      (audio && !text(a.transcription)) || (!audio && a.transcription != null && a.transcription !== '') ||
      (a.emergentThemesDetected != null && !strings(a.emergentThemesDetected)) ||
      (a.extractedMetadata != null && (typeof a.extractedMetadata !== 'object' ||
        Array.isArray(a.extractedMetadata) || Object.values(a.extractedMetadata).some(v => v != null && typeof v !== 'string')))) {
    throw new InvalidAnalysis();
  }
}

export function countryName(pais: unknown, country: unknown) {
  const value = [pais, country].map(v => String(v ?? '').trim())
    .find(v => v && !/^(desconocido|sin especificar|n\/a|unknown)$/i.test(v)) || '';
  if (/^(es|esp|españa|espana|spain|spagna)$/i.test(value)) return 'España';
  if (/^(it|ita|italia|italy)$/i.test(value)) return 'Italia';
  return value;
}

// Only collapse whitespace. Accents, punctuation, omissions and translations matter.
export function normalizeSource(text: string) {
  return text.replace(/\s+/gu, ' ').trim();
}

export function validTimes(start: number, end: number) {
  return Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start;
}

// A misaligned list cannot be mapped safely. Keep the quotes without guessing a time.
export function quoteTiming(group: AnalisisTematico, index: number, model: string | null): AudioRange | null {
  const ranges = group.marcas_segundos;
  if (!Array.isArray(ranges) || ranges.length !== group.citas_textuales.length) return null;
  const range = ranges[index];
  if (!range || !validTimes(range.inicio, range.fin)) return null;
  return { start: range.inicio, end: range.fin, origin: model ? 'estimated' : 'imported' };
}

export function locateQuote(source: string, quote: string, occurrence = 1) {
  const literal = normalizeSource(quote);
  let position = -1;
  let count = 0;
  if (literal) {
    for (let at = source.indexOf(literal); at >= 0; at = source.indexOf(literal, at + 1)) {
      if (++count === occurrence) position = at;
    }
  }
  if (position < 0) return { match: 'missing' as const, count };
  const end = position + literal.length;
  return {
    count, occurrence,
    match: count > 1 ? 'multiple' as const : 'exact' as const,
    before: source.slice(Math.max(0, position - 150), position),
    literal,
    after: source.slice(end, end + 150)
  };
}
