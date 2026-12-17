export const matchLabels: Record<string, string> = {
  exact: 'Coincidencia literal',
  multiple: 'Varias coincidencias',
  missing: 'Sin coincidencia',
  unchecked: 'Sin cotejar'
};
export const reviewLabels: Record<string, string> = {
  pending: 'Pendiente',
  flagged: 'En duda',
  confirmed: 'Confirmada'
};

export const timingLabels: Record<string, string> = {
  estimated: 'Estimación de IA',
  manual: 'Marca manual',
  imported: 'Marca importada'
};

export function clockTime(seconds: number) {
  const ticks = Math.round(seconds * 10);
  const two = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(ticks / 36000);
  return (hours ? two(hours) + ':' : '') + two(Math.floor(ticks / 600) % 60) + ':' +
    two(Math.floor(ticks / 10) % 60) + '.' + ticks % 10;
}
