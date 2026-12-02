// Pure helpers that turn raw OpenStreetMap ways into pistes and lifts.

export const DIFFICULTIES = ['green', 'blue', 'red', 'black', 'freeride'];

const OSM_DIFFICULTY = {
  novice: 'green',
  easy: 'blue',
  intermediate: 'red',
  advanced: 'black',
  expert: 'black',
  freeride: 'freeride',
  extreme: 'freeride',
};

export const LIFT_TYPES = {
  cable_car: 'cable_car',
  gondola: 'gondola',
  mixed_lift: 'gondola',
  chair_lift: 'chair_lift',
  drag_lift: 'drag_lift',
  't-bar': 'drag_lift',
  'j-bar': 'drag_lift',
  platter: 'drag_lift',
  rope_tow: 'drag_lift',
  magic_carpet: 'magic_carpet',
};

/** @returns {string|null} normalised lift type for an OSM aerialway value. */
export function liftTypeOf(aerialway) {
  return Object.hasOwn(LIFT_TYPES, aerialway ?? '') ? LIFT_TYPES[aerialway] : null;
}

export const ZONES = ['Beret', 'Baqueira', 'Baciver', 'Bonaigua'];

/** @returns {string|null} one of DIFFICULTIES, or null when OSM gives none. */
export function difficultyOf(tags) {
  const value = tags['piste:difficulty'];
  return Object.hasOwn(OSM_DIFFICULTY, value ?? '') ? OSM_DIFFICULTY[value] : null;
}

/**
 * Approximate sector of a point, following the main ridges of the domain:
 * Beret on the northern plateau, Baciver under the Tuc de Vacivèr, Bonaigua
 * on the Pallars side of the pass, and Baqueira in between.
 * It is a geometric rule of thumb, not the official sector boundary.
 */
export function zoneOf(lon, lat) {
  if (lat > 42.714) return 'Beret';
  if (lat < 42.685 && lon > 0.963) return 'Bonaigua';
  if (lon > 0.979 && lat > 42.695) return 'Baciver';
  return 'Baqueira';
}

/** False for slopes outside the Baqueira Beret domain (village sledging runs, etc.). */
export function isInDomain(lon, lat) {
  return lon > 0.915 && lon < 1.02 && lat > 42.64 && lat < 42.745;
}

export function isClosed(points) {
  if (points.length < 4) return false;
  const first = points[0];
  const last = points[points.length - 1];
  return first[0] === last[0] && first[1] === last[1];
}

/** Length of a polyline of [x, z] points, following the terrain when given. */
export function lineLength(points, elevationAt = () => 0) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i - 1];
    const [x1, z1] = points[i];
    total += Math.hypot(x1 - x0, z1 - z0, elevationAt(x1, z1) - elevationAt(x0, z0));
  }
  return total;
}

/**
 * Groups lines into clusters whose endpoints lie within `tolerance` metres of
 * any vertex of another line in the cluster (union-find).
 * @param {Array<Array<[number, number]>>} lines
 * @returns {number[][]} indices of `lines` per cluster
 */
export function clusterLines(lines, tolerance) {
  const parent = lines.map((_, i) => i);
  const find = (i) => {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    while (parent[i] !== root) [parent[i], i] = [root, parent[i]];
    return root;
  };
  const touches = (a, b) => {
    const ends = [a[0], a[a.length - 1]];
    return ends.some(([ex, ez]) => b.some(([x, z]) => Math.hypot(x - ex, z - ez) <= tolerance));
  };
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      if (find(i) !== find(j) && (touches(lines[i], lines[j]) || touches(lines[j], lines[i]))) {
        parent[find(j)] = find(i);
      }
    }
  }
  const clusters = new Map();
  lines.forEach((_, i) => {
    const root = find(i);
    clusters.set(root, [...(clusters.get(root) ?? []), i]);
  });
  return [...clusters.values()];
}

/** Elevation and length figures for a set of lines. */
export function lineStats(lines, elevationAt) {
  let top = -Infinity;
  let bottom = Infinity;
  let length = 0;
  for (const line of lines) {
    length += lineLength(line, elevationAt);
    for (const [x, z] of line) {
      const h = elevationAt(x, z);
      top = Math.max(top, h);
      bottom = Math.min(bottom, h);
    }
  }
  return {
    len: Math.round(length),
    top: Math.round(top),
    bottom: Math.round(bottom),
    drop: Math.round(top - bottom),
  };
}

function centroid(lines) {
  let sx = 0;
  let sz = 0;
  let n = 0;
  for (const line of lines) {
    for (const [x, z] of line) {
      sx += x;
      sz += z;
      n++;
    }
  }
  return [sx / n, sz / n];
}

const CLUSTER_TOLERANCE_M = 60;

/**
 * Builds pistes from downhill ways. Ways sharing name and difficulty are
 * merged when they touch; unnamed ways are merged per difficulty.
 * @param {Array<{name: string|null, diff: string, ref: string|null, points: Array<[number, number]>}>} ways
 * @param {{elevationAt: Function, zoneAt: (x: number, z: number) => string}} deps
 */
export function buildPistes(ways, { elevationAt, zoneAt, keep = () => true }) {
  const groups = new Map();
  for (const way of ways) {
    const key = `${way.name ?? ''}|${way.diff}`;
    groups.set(key, [...(groups.get(key) ?? []), way]);
  }
  const pistes = [];
  for (const group of groups.values()) {
    const lines = group.map((way) => way.points);
    for (const indices of clusterLines(lines, CLUSTER_TOLERANCE_M)) {
      const clusterLinesList = indices.map((i) => lines[i]);
      const [cx, cz] = centroid(clusterLinesList);
      if (!keep(cx, cz)) continue;
      pistes.push({
        name: group[0].name,
        diff: group[0].diff,
        ref: indices.map((i) => group[i].ref).find(Boolean) ?? null,
        zone: zoneAt(cx, cz),
        ...lineStats(clusterLinesList, elevationAt),
        lines: clusterLinesList,
      });
    }
  }
  return pistes;
}
