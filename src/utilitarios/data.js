/**
 * Dia no fuso do aparelho, em AAAA-MM-DD. `toISOString()` usa o horário de Londres:
 * no Brasil, a partir das 21h ele já devolve o dia seguinte.
 */
export function dataLocal(data = new Date()) {
  const d = data instanceof Date ? data : new Date(data);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Hora no fuso do aparelho, em HH:MM. */
export function horaLocal(data = new Date()) {
  return `${String(data.getHours()).padStart(2, '0')}:${String(data.getMinutes()).padStart(2, '0')}`;
}
