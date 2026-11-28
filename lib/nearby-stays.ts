export type Stay = { entrada: string; salida: string };
export type StayOption = Stay & { total: number };
type Dome = { id: string; nombre: string };
type Occupation = { domo_id: string; fecha_inicio: string; fecha_fin: string };

export function freeDomes(domes: Dome[], occupied: Occupation[], stay: Stay) {
  return domes.filter(dome => !occupied.some(row => row.domo_id === dome.id &&
    row.fecha_inicio < stay.salida && row.fecha_fin > stay.entrada));
}

export function shiftDay(day: string, offset: number) {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export const nearbyDays = 7;
export function nearbyStays(stay: Stay, earliest: string, domes: Dome[], occupied: Occupation[]) {
  const candidates: Stay[] = [];
  for (let distance = 1; distance <= nearbyDays; distance++) {
    for (const offset of [distance, -distance]) {
      const entrada = shiftDay(stay.entrada, offset);
      const candidate = { entrada, salida: shiftDay(stay.salida, offset) };
      if (entrada >= earliest && freeDomes(domes, occupied, candidate).length) candidates.push(candidate);
    }
  }
  return candidates;
}
