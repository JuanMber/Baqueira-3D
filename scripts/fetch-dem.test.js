import { describe, expect, test } from 'vitest';
import { parseAsciiGrid } from './fetch-dem.js';

describe('parseAsciiGrid', () => {
  test('reads the header and the values row by row', () => {
    const text = 'ncols 3\r\nnrows 2\r\nxllcorner 0\r\nyllcorner 0\r\ndx 5\r\ndy 5\r\n 1.5 2 3\r\n 4 5 6.25\r\n';
    const grid = parseAsciiGrid(text);
    expect(grid.cols).toBe(3);
    expect(grid.rows).toBe(2);
    expect([...grid.values]).toEqual([1.5, 2, 3, 4, 5, 6.25]);
  });

  test('turns NODATA cells into NaN', () => {
    const grid = parseAsciiGrid('ncols 2\nnrows 1\nNODATA_value -9999\n-9999 1200\n');
    expect(Number.isNaN(grid.values[0])).toBe(true);
    expect(grid.values[1]).toBe(1200);
  });

  test('rejects a grid with the wrong number of values', () => {
    expect(() => parseAsciiGrid('ncols 2\nnrows 2\n1 2 3\n')).toThrow(/expected 4/);
  });
});
