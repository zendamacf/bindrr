import { describe, expect, it } from 'vitest';
import { parseCsv } from './parseCsv';
import { csvLine } from './serializeCsv';

describe('csvLine', () => {
  it('quotes only fields that need it and ends with CRLF', () => {
    expect(csvLine(['a', 'b,c', 'say "hi"', ''])).toBe('a,"b,c","say ""hi""",\r\n');
  });

  it('gives text that parseCsv reads back to the same fields', () => {
    const rows = [
      ['Borborygmos, Enraged', 'dgm'],
      ['Kongming, "Sleeping Dragon"', 'p3k'],
      ['Multi\r\nline', ' padded '],
    ];
    expect(parseCsv(rows.map(csvLine).join('')).map((record) => record.fields)).toEqual(rows);
  });
});
