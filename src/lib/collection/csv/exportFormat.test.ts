import { describe, expect, it } from 'vitest';
import { EXPORT_COLUMNS, exportFilename, exportRowFields } from './exportFormat';
import { parseImportRows } from './parseImportRows';
import { csvLine } from './serializeCsv';

describe('exportRowFields', () => {
  it('gives the fields in the order of EXPORT_COLUMNS, with a lowercase set code', () => {
    expect(
      exportRowFields({
        name: 'Lightning Bolt',
        setCode: 'LEA',
        setName: 'Alpha',
        collectorNumber: '161',
        quantity: 4,
        language: 'en',
        finish: 'foil',
        scryfallId: 'abc',
      }),
    ).toEqual(['Lightning Bolt', 'lea', '161', '4', 'en', 'foil', 'abc']);
  });

  it('gives an empty scryfall_id when the printing has none', () => {
    expect(
      exportRowFields({
        name: 'Any Card',
        setCode: '',
        setName: '',
        collectorNumber: '',
        quantity: 1,
        language: '',
        finish: 'any',
        scryfallId: null,
      }),
    ).toEqual(['Any Card', '', '', '1', '', 'any', '']);
  });

  it('makes a file that the import can read', () => {
    const scryfallId = '0000579f-7b35-4ed3-b44c-db2a538066fe';
    const text = [
      csvLine(EXPORT_COLUMNS),
      csvLine(
        exportRowFields({
          name: 'Borborygmos, Enraged',
          setCode: 'DGM',
          setName: 'Maze',
          collectorNumber: '123a',
          quantity: 3,
          language: 'ja',
          finish: 'etched',
          scryfallId,
        }),
      ),
    ].join('');

    const result = parseImportRows(`\uFEFF${text}`);

    expect(result.fatal).toBeNull();
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        line: 2,
        set: 'dgm',
        collectorNumber: '123a',
        language: 'ja',
        finish: 'etched',
        quantity: 3,
        scryfallId,
      },
    ]);
  });
});

describe('exportFilename', () => {
  it('uses the UTC date, not the server time zone', () => {
    expect(exportFilename('wishlist', new Date('2026-12-13T23:30:00Z'))).toBe(
      'bindrr-wishlist-2026-12-13.csv',
    );
  });
});
