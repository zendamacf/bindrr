import type { ImportFormat } from './formats';

// Same column names as the import, so a collection export can be imported again.
// The import ignores `name`; it is there for people who read the file.
export const EXPORT_COLUMNS = [
  'name',
  'set',
  'collector_number',
  'quantity',
  'language',
  'finish',
  'scryfall_id',
] as const;

export const EXPORT_BATCH_SIZE = 1000;

export type ExportKind = 'collection' | 'wishlist';

export type ExportRow = {
  name: string;
  /** Empty for a wishlist entry for any printing, because it has no printing. */
  setCode: string;
  setName: string;
  collectorNumber: string;
  quantity: number;
  /** Empty for a wishlist entry for any printing, because it has no printing. */
  language: string;
  /** Can be `any` in a wishlist export, which the import does not accept. */
  finish: string;
  scryfallId: string | null;
};

export type ExportFilters = {
  filterSearch?: string;
  filterSet?: number;
  filterRarity?: string;
};

export function exportRowFields(row: ExportRow): string[] {
  return [
    row.name,
    row.setCode.toLowerCase(),
    row.collectorNumber,
    String(row.quantity),
    row.language,
    row.finish,
    row.scryfallId ?? '',
  ];
}

export function exportFilename(
  kind: ExportKind,
  now: Date = new Date(),
  format: ImportFormat = 'bindrr',
): string {
  const app = format === 'bindrr' ? '' : `-${format}`;
  return `bindrr-${kind}${app}-${now.toISOString().slice(0, 10)}.csv`;
}

/**
 * Pages by ID instead of OFFSET, so each page costs the same on a large collection
 * and the export never holds all rows in memory.
 */
export async function* batchesById<TRow extends { id: number }>(
  fetchPage: (afterId: number, limit: number) => Promise<TRow[]>,
  toExportRow: (row: TRow) => ExportRow,
  batchSize: number = EXPORT_BATCH_SIZE,
): AsyncGenerator<ExportRow[]> {
  let afterId = 0;
  for (;;) {
    const rows = await fetchPage(afterId, batchSize);
    if (rows.length > 0) yield rows.map(toExportRow);
    if (rows.length < batchSize) return;
    afterId = rows[rows.length - 1].id;
  }
}
