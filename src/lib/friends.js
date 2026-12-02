// Pure helpers for sharing positions with a closed group of friends.

// No 0/O, 1/I: codes are read aloud and typed on phones.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

const MIN_MOVE_M = 25;
const MIN_INTERVAL_MS = 10 * 1000;
const HEARTBEAT_MS = 60 * 1000;
const PURGE_AFTER_MS = 12 * 60 * 60 * 1000;
const MAX_NAME_CHARS = 40;
// Same limit as database.rules.json. A 128 px JPEG is about 8000 characters.
export const MAX_AVATAR_CHARS = 30000;
const DATA_AVATAR = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const METRES_PER_DEGREE = 111320;

const AVATAR_COLORS = ['#e4572e', '#2a9d8f', '#7b2cbf', '#f4a259', '#1d70a2', '#c9184a', '#588157', '#bc6c25'];

/**
 * Random invite code such as "K7MZ2QPA".
 * @param {(length: number) => Uint8Array} randomBytes
 */
export function makeGroupCode(randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  // 256 is a multiple of 32, so the modulo keeps every character equally likely.
  return Array.from(randomBytes(CODE_LENGTH), (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
}

/** Upper-cases and strips spaces or dashes; returns null when it is not a valid code. */
export function normalizeGroupCode(input) {
  if (typeof input !== 'string') return null;
  const code = input.toUpperCase().replace(/[\s-]/g, '');
  return CODE_PATTERN.test(code) ? code : null;
}

function distanceM(a, b) {
  const dx = (b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, b.lat - a.lat) * METRES_PER_DEGREE;
}

/**
 * Whether a new GPS fix is worth sending: on the first fix, after moving a bit,
 * or as a heartbeat so friends see the position is fresh.
 * @param {{lon: number, lat: number, t: number}|null} last
 * @param {{lon: number, lat: number, t: number}} next
 */
export function shouldSend(last, next) {
  if (!last) return true;
  const elapsed = next.t - last.t;
  if (elapsed >= HEARTBEAT_MS) return true;
  return elapsed >= MIN_INTERVAL_MS && distanceM(last, next) >= MIN_MOVE_M;
}

/** Positions are only shown on the day they were sent (local time). */
export function isToday(t, now) {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  return t >= midnight.getTime();
}

/** Old positions any member may delete (the database rules check the same age). */
export const isPurgeable = (t, now) => now - t > PURGE_AFTER_MS;

export function agoText(t, now) {
  const minutes = Math.floor((now - t) / 60000);
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  return `hace ${Math.floor(minutes / 60)} h`;
}

export function initials(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
}

export function colorOf(uid) {
  let hash = 0;
  for (const char of uid) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

/** A display name: trimmed, at most 40 characters, never empty. */
export function cleanName(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim().slice(0, MAX_NAME_CHARS);
  return name || null;
}

/**
 * Avatar picture: a Google profile photo over https, or a small JPEG/WebP data URL made on
 * the phone (see ui/avatar-picker.js). Anything else falls back to initials.
 */
export function cleanAvatar(value) {
  if (typeof value !== 'string' || value.length > MAX_AVATAR_CHARS) return null;
  if (DATA_AVATAR.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.endsWith('.googleusercontent.com') ? url.href : null;
  } catch {
    return null;
  }
}

/** Centre square of a width x height picture, for the avatar crop. */
export function squareCrop(width, height) {
  const size = Math.min(width, height);
  return { sx: Math.round((width - size) / 2), sy: Math.round((height - size) / 2), size };
}

/**
 * Members as stored under groups/{code}/members: { uid: {name, photo?} }, or a bare name
 * from before profiles existed.
 * @returns {{uid: string, name: string, photo: string|null}[]}
 */
export function readMembers(raw) {
  return Object.entries(raw ?? {}).flatMap(([uid, value]) => {
    const profile = typeof value === 'string' ? { name: value } : value;
    const name = cleanName(profile?.name);
    return name ? [{ uid, name, photo: cleanAvatar(profile.photo) }] : [];
  });
}

/**
 * Positions as stored under groups/{code}/positions. Written by other people, so every field is checked.
 * Names and pictures come from the member list, never from here.
 * @returns {{uid: string, lon: number, lat: number, t: number}[]}
 */
export function readPositions(raw) {
  return Object.entries(raw ?? {}).flatMap(([uid, value]) => {
    if (!value || typeof value !== 'object') return [];
    const { lon, lat, t } = value;
    if (![lon, lat, t].every(Number.isFinite)) return [];
    return [{ uid, lon, lat, t }];
  });
}
