// The group's usual meeting place: a feature of the map singled out by name (see src/site.js).
import { normalizeText } from '../ui/dom.js';

const ARRIVED_M = 80;
const COLLECTIONS = { food: 'food', lift: 'lifts', piste: 'pistes' };

/**
 * Finds the meeting place and returns the data with its name spelled as configured
 * (OpenStreetMap may have it wrong). The original data is not modified.
 * @param {object} data map data
 * @param {{kind: string, match: string, name: string}|null} spec
 * @returns {{data: object, point: {kind: string, id: number, name: string, x: number, z: number}|null}}
 */
export function findMeetingPoint(data, spec) {
  const collection = spec ? COLLECTIONS[spec.kind] : null;
  const items = collection ? data[collection] ?? [] : [];
  const needle = spec ? normalizeText(spec.match) : '';
  const found = items.find((item) => item.name && normalizeText(item.name).includes(needle));
  if (!found) return { data, point: null };
  const renamed = { ...found, name: spec.name };
  return {
    data: { ...data, [collection]: items.map((item) => (item === found ? renamed : item)) },
    point: { kind: spec.kind, id: found.id, name: spec.name, x: found.x, z: found.z },
  };
}

/** Whether a position in the local frame is at the meeting place. */
export function isAtMeetingPoint(point, position) {
  if (!point || !position) return false;
  return Math.hypot(position.x - point.x, position.z - point.z) <= ARRIVED_M;
}
