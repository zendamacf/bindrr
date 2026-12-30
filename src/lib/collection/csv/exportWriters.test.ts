import { describe, expect, it } from 'vitest';
import type { ExportRow } from './exportFormat';
import { EXPORT_WRITERS } from './exportWriters';
import { IMPORT_FORMATS } from './formats';
import { parseImportRows } from './parseImportRows';
import { csvLine } from './serializeCsv';

function row(overrides: Partial<ExportRow> = {}): ExportRow {
  return {
    name: 'Brago, King Eternal',
    setCode: 'CMR',
    setName: 'Commander Legends',
    collectorNumber: '516',
    quantity: 8,
    language: 'en',
    finish: 'etched',
    scryfallId: 'fb8bb45f-5f65-4ee4-a64e-d5e8f758d9e9',
    ...overrides,
  };
}

const ROWS = [
  row(),
  row({ collectorNumber: '74★', finish: 'foil', quantity: 10 }),
  row({ collectorNumber: '42', finish: 'nonfoil', language: 'ja', quantity: 5 }),
  row({ collectorNumber: '253', finish: 'nonfoil', language: 'zhs', quantity: 7 }),
];

function write(format: (typeof IMPORT_FORMATS)[number], rows: ExportRow[]): string {
  const writer = EXPORT_WRITERS[format];
  return csvLine(writer.columns) + rows.map((item) => csvLine(writer.fields(item))).join('');
}

describe('EXPORT_WRITERS', () => {
  it.each(IMPORT_FORMATS)('writes a %s file that the import reads back', (format) => {
    const result = parseImportRows(write(format, ROWS));

    expect(result).toMatchObject({ format, fatal: null, errors: [] });
    expect(result.rows.map((r) => [r.quantity, r.finish, r.language])).toEqual([
      [8, 'etched', 'en'],
      [10, 'foil', 'en'],
      [5, 'nonfoil', 'ja'],
      [7, 'nonfoil', 'zhs'],
    ]);
  });

  it('writes Deckbox notes for etched and alternate art cards', () => {
    const { columns, fields } = EXPORT_WRITERS.deckbox;
    const values = (item: ExportRow) =>
      Object.fromEntries(fields(item).map((value, i) => [columns[i], value]));

    expect(values(row())).toMatchObject({ Foil: 'foil', 'Printing Note': 'Foil Etched' });
    expect(values(row({ collectorNumber: '74★', finish: 'foil' }))).toMatchObject({
      'Card Number': '74',
      'Printing Note': 'Alternate Art',
    });
  });

  it.each(IMPORT_FORMATS)('writes a wishlist entry for any printing as %s', (format) => {
    const any = row({
      setCode: '',
      setName: '',
      collectorNumber: '',
      language: '',
      finish: 'any',
      scryfallId: null,
    });
    const { columns, fields } = EXPORT_WRITERS[format];

    expect(fields(any)).toHaveLength(columns.length);
    expect(fields(any)).toContain('Brago, King Eternal');
  });
});
