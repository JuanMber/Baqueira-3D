// Shared configuration for the data pipeline.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lonLatToTile, tileBounds } from '../src/lib/mercator.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const RAW_DIR = path.join(ROOT, 'raw');
export const DATA_DIR = path.join(ROOT, 'public', 'data');
export const ORTHO_DIR = path.join(DATA_DIR, 'ortho');
export const WEBCAMS_FILE = path.join(ROOT, 'scripts', 'webcams.json');

// Baqueira Beret and the upper Val d'Aran, from Arties (west) to Montgarri (north).
// It stays south of the French border, where the Spanish IGN data ends.
export const AREA = { west: 0.865, east: 1.04, south: 42.632, north: 42.765 };

// The ski domain gets sharper imagery.
export const DETAIL_AREA = { west: 0.925, east: 1.01, south: 42.645, north: 42.742 };

// Place labels shown on the map.
export const RESORTS = [
  { name: 'Baqueira 1500', lon: 0.9316, lat: 42.6993 },
  { name: 'Beret 1850', lon: 0.967, lat: 42.7275 },
  { name: 'Bonaigua', lon: 0.9804, lat: 42.6636 },
  { name: 'Salardú', lon: 0.905, lat: 42.7083 },
  { name: 'Tredòs', lon: 0.9159, lat: 42.702 },
  { name: 'Arties', lon: 0.8721, lat: 42.7001 },
  { name: 'Gessa', lon: 0.8899, lat: 42.7058 },
  { name: 'Unha', lon: 0.9021, lat: 42.7102 },
  { name: 'Bagergue', lon: 0.9162, lat: 42.7191 },
  { name: 'Montgarri', lon: 1.004, lat: 42.7604 },
];

// The terrain is cut in chunks that match XYZ tiles at this zoom.
export const CHUNK_ZOOM = 13;
export const CELLS_PER_CHUNK = 128;
export const BASE_ORTHO_ZOOM = 14; // 512 px per chunk, ~6.7 m/px
export const DETAIL_ORTHO_ZOOM = 15; // 1024 px per chunk, ~3.4 m/px

export const USER_AGENT = 'baqueira-3d-map/0.1 (personal ski map project)';

function tileRange(area, zoom) {
  const [x0, y0] = lonLatToTile(area.west, area.north, zoom);
  const [x1, y1] = lonLatToTile(area.east, area.south, zoom);
  return { x0, y0, x1, y1 };
}

export function chunkGrid() {
  const range = tileRange(AREA, CHUNK_ZOOM);
  const detail = tileRange(DETAIL_AREA, CHUNK_ZOOM);
  const nx = range.x1 - range.x0 + 1;
  const ny = range.y1 - range.y0 + 1;
  const nw = tileBounds(range.x0, range.y0, CHUNK_ZOOM);
  const se = tileBounds(range.x1, range.y1, CHUNK_ZOOM);
  const chunks = [];
  for (let cy = 0; cy < ny; cy++) {
    for (let cx = 0; cx < nx; cx++) {
      const tx = range.x0 + cx;
      const ty = range.y0 + cy;
      const isDetail = tx >= detail.x0 && tx <= detail.x1 && ty >= detail.y0 && ty <= detail.y1;
      chunks.push({ cx, cy, tx, ty, detail: isDetail });
    }
  }
  return {
    zoom: CHUNK_ZOOM,
    nx,
    ny,
    cols: nx * CELLS_PER_CHUNK + 1,
    rows: ny * CELLS_PER_CHUNK + 1,
    extent: { minX: nw.minX, maxX: se.maxX, minY: se.minY, maxY: nw.maxY },
    chunks,
  };
}

const isRetryable = (status) => status === 429 || status >= 500;

/**
 * fetch with a timeout that retries network errors, 429 and 5xx. The body is
 * read by `read` inside the retry loop, so a dropped download is retried too.
 * @template T
 * @param {string} url
 * @param {(res: Response) => Promise<T>} read
 * @param {RequestInit} [options]
 * @returns {Promise<T>}
 */
export async function fetchWithRetry(url, read, options = {}, attempts = 4) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, {
        ...options,
        headers: { 'User-Agent': USER_AGENT, ...options.headers },
        signal: AbortSignal.timeout(180_000),
      });
      if (res.ok) return await read(res);
      lastError = new Error(`HTTP ${res.status} for ${url}`);
      if (!isRetryable(res.status)) break;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000 * 2 ** i));
  }
  throw new Error(`Request failed: ${url}`, { cause: lastError });
}
