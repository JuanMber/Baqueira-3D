import { describe, expect, test } from 'vitest';
import {
  agoText,
  colorOf,
  initials,
  isPurgeable,
  isToday,
  makeGroupCode,
  normalizeGroupCode,
  readMembers,
  readPositions,
  shouldSend,
} from './friends.js';

const NOON = new Date(2026, 11, 2, 12, 0, 0).getTime();
const MIN = 60 * 1000;

describe('group codes', () => {
  test('makes 8-character codes from an unambiguous alphabet', () => {
    const bytes = Uint8Array.from([0, 1, 31, 32, 255, 8, 14, 30]);
    const code = makeGroupCode(() => bytes);
    expect(code).toBe('AB9A9JQ8');
    expect(normalizeGroupCode(code)).toBe(code);
  });

  test('normalizes what people type or paste', () => {
    expect(normalizeGroupCode(' abz9-jq8a ')).toBe('ABZ9JQ8A');
    expect(normalizeGroupCode('ABZ9 JQ8A')).toBe('ABZ9JQ8A');
  });

  test('rejects codes with the wrong length or ambiguous characters', () => {
    expect(normalizeGroupCode('ABC')).toBeNull();
    expect(normalizeGroupCode('ABCDEFG0')).toBeNull();
    expect(normalizeGroupCode('ABCDEFGI')).toBeNull();
    expect(normalizeGroupCode(null)).toBeNull();
  });
});

describe('shouldSend', () => {
  const at = (lon, lat, t) => ({ lon, lat, t });

  test('always sends the first fix', () => {
    expect(shouldSend(null, at(0.95, 42.7, NOON))).toBe(true);
  });

  test('waits until the skier has moved and some time has passed', () => {
    const last = at(0.95, 42.7, NOON);
    expect(shouldSend(last, at(0.95, 42.7001, NOON + 30 * 1000))).toBe(false); // 11 m
    expect(shouldSend(last, at(0.95, 42.701, NOON + 5 * 1000))).toBe(false); // too soon
    expect(shouldSend(last, at(0.95, 42.701, NOON + 15 * 1000))).toBe(true); // 111 m
  });

  test('sends a heartbeat when standing still for a while', () => {
    expect(shouldSend(at(0.95, 42.7, NOON), at(0.95, 42.7, NOON + 2 * MIN))).toBe(true);
  });
});

describe('time helpers', () => {
  test('a position from before midnight is not shown today', () => {
    expect(isToday(NOON - 11 * 60 * MIN, NOON)).toBe(true);
    expect(isToday(NOON - 13 * 60 * MIN, NOON)).toBe(false);
  });

  test('positions older than 12 hours can be purged', () => {
    expect(isPurgeable(NOON - 13 * 60 * MIN, NOON)).toBe(true);
    expect(isPurgeable(NOON - 60 * MIN, NOON)).toBe(false);
  });

  test('says how long ago a position was sent', () => {
    expect(agoText(NOON - 20 * 1000, NOON)).toBe('ahora');
    expect(agoText(NOON - 7 * MIN, NOON)).toBe('hace 7 min');
    expect(agoText(NOON - 150 * MIN, NOON)).toBe('hace 2 h');
  });
});

describe('avatars', () => {
  test('initials come from the first two words', () => {
    expect(initials('Juan Martín Bernal')).toBe('JM');
    expect(initials('  ana ')).toBe('A');
    expect(initials('')).toBe('?');
  });

  test('each person keeps the same colour', () => {
    expect(colorOf('uid-1')).toBe(colorOf('uid-1'));
    expect(colorOf('uid-1')).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('reading untrusted group data', () => {
  test('keeps valid members with a usable name', () => {
    expect(readMembers({ a: 'Ana', b: '', c: 42, d: 'x'.repeat(80) })).toEqual([
      { uid: 'a', name: 'Ana' },
      { uid: 'd', name: 'x'.repeat(40) },
    ]);
    expect(readMembers(null)).toEqual([]);
  });

  test('keeps positions with finite coordinates and a safe photo', () => {
    const positions = readPositions({
      a: { name: 'Ana', lon: 0.95, lat: 42.7, t: NOON, photo: 'https://lh3.googleusercontent.com/a/x' },
      b: { name: 'Bea', lon: 'x', lat: 42.7, t: NOON },
      c: { name: 'Carla', lon: 0.96, lat: 42.71, t: NOON, photo: 'javascript:alert(1)' },
      d: null,
    });
    expect(positions.map((p) => p.uid)).toEqual(['a', 'c']);
    expect(positions[0].photo).toBe('https://lh3.googleusercontent.com/a/x');
    expect(positions[1].photo).toBeNull();
  });
});
