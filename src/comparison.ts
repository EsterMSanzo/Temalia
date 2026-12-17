import type { Analysis } from './types';

function collect(analysis: Analysis) {
  const themes = new Map<string, { name: string; quotes: string[] }>();
  for (const group of analysis.analisis_tematico || []) {
    const name = group.tema.trim().replace(/\s+/gu, ' ');
    const key = name.toLocaleLowerCase('es');
    const item = themes.get(key) || { name, quotes: [] };
    item.quotes.push(...group.citas_textuales);
    themes.set(key, item);
  }
  return themes;
}

export function compareThemes(a: Analysis, b: Analysis) {
  const left = collect(a);
  const right = collect(b);
  return [...new Set([...left.keys(), ...right.keys()])].map(key => {
    const first = left.get(key);
    const second = right.get(key);
    const normalize = (quote: string) => quote.trim().replace(/\s+/gu, ' ');
    const originals = new Set(first?.quotes.map(normalize));
    return {
      theme: first?.name ?? second!.name,
      left: first?.quotes || [], right: second?.quotes || [],
      shared: !!first && !!second,
      matches: [...new Set(second?.quotes.map(normalize))].filter(q => originals.has(q)).length
    };
  });
}
