import { DEFAULT_SCRYFALL_LANGUAGE } from '../../scryfall/languages';
import type { CardFinish } from '../finish';
import { detectFormat, FORMATS, type ImportFormat, normalizeHeader } from './formats';
import { parseCsv } from './parseCsv';

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 5000;
export const IMPORT_MAX_QUANTITY = 99999;

export type ImportRow = {
  /** Line number in the CSV file (the header is line 1). */
  line: number;
  set: string;
  collectorNumber: string;
  language: string;
  finish: CardFinish;
  quantity: number;
  scryfallId: string | null;
  /** The card name in the file of another app. The found printing must have this name. */
  name?: string;
  /** The set name, for a file that has no set codes. `set` is empty until it is looked up. */
  setName?: string;
  /** The file marks the printing as alternate art. */
  alternateArt?: true;
  /** The user picked the printing and finish from the card search. */
  corrected?: true;
};

/** The values of a line as the file has them, to show the user a line with a problem. */
export type ImportLineSource = {
  name: string;
  set: string;
  collectorNumber: string;
  quantity: string;
  finish: string;
  language: string;
};

export type ImportRowError = {
  line: number;
  reason: string;
  source?: ImportLineSource;
  /** The import leaves out this line on purpose, so the user cannot fix it. */
  excluded?: true;
};

export type ParseImportResult = {
  rows: ImportRow[];
  errors: ImportRowError[];
  /** Set when the file cannot be read at all (for example a missing column). */
  fatal: string | null;
  /** The format that was used to read the file. */
  format: ImportFormat;
  /** The values of each data line, keyed by line number. */
  sources: Map<number, ImportLineSource>;
};

export const SCRYFALL_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const TRUE_VALUES = new Set(['true', '1', 'yes', 'y', 'foil', 'etched']);
const FALSE_VALUES = new Set(['', 'false', '0', 'no', 'n']);

function parseBoolean(value: string): boolean | null {
  const normalized = value.trim().toLowerCase();
  if (TRUE_VALUES.has(normalized)) return true;
  if (FALSE_VALUES.has(normalized)) return false;
  return null;
}

/**
 * Reads CSV text and returns valid rows and row errors.
 * It reads the bindrr format and the formats of other apps (see `formats.ts`).
 * Without a `requested` format, the header row gives the format.
 */
export function parseImportRows(text: string, requested?: ImportFormat): ParseImportResult {
  const records = parseCsv(text);
  const sources = new Map<number, ImportLineSource>();
  const empty = { rows: [], errors: [], format: requested ?? 'bindrr', sources };

  if (records.length === 0) {
    return { ...empty, fatal: 'The file is empty.' };
  }

  const header = records[0].fields.map(normalizeHeader);
  const format = requested ?? detectFormat(header);
  const { columns, toLanguageCode, setIsName, missingColumnsHint } = FORMATS[format];
  const isOtherApp = format !== 'bindrr';
  const column = (name: string | undefined) => (name ? header.indexOf(normalizeHeader(name)) : -1);

  const setIdx = column(columns.set);
  const numberIdx = column(columns.collectorNumber);
  const quantityIdx = column(columns.quantity);
  const missing = [
    setIdx < 0 && columns.set,
    numberIdx < 0 && columns.collectorNumber,
    quantityIdx < 0 && columns.quantity,
  ].filter(Boolean);
  if (missing.length > 0) {
    const hint = missingColumnsHint ? ` ${missingColumnsHint}` : '';
    return { ...empty, format, fatal: `Missing required column: ${missing.join(', ')}.${hint}` };
  }

  const languageIdx = column(columns.language);
  const finishIdx = column(columns.finish);
  const foilIdx = column(columns.foil);
  const etchedIdx = column(columns.etched);
  const scryfallIdIdx = column(columns.scryfallId);
  const nameIdx = column(columns.name);
  // The bindrr format has a `name` column that the import does not use.
  const shownNameIdx = column(columns.name ?? 'name');
  const proxyIdx = column(columns.proxy);
  const noteIdx = column(columns.note);

  const dataRecords = records.slice(1);
  if (dataRecords.length > IMPORT_MAX_ROWS) {
    return { ...empty, format, fatal: `The file has more than ${IMPORT_MAX_ROWS} rows.` };
  }

  const rows: ImportRow[] = [];
  const errors: ImportRowError[] = [];

  for (const { line, fields } of dataRecords) {
    const cell = (index: number) => (index >= 0 ? (fields[index] ?? '').trim() : '');
    const fail = (reason: string) => errors.push({ line, reason });
    sources.set(line, {
      name: cell(shownNameIdx),
      set: cell(setIdx),
      collectorNumber: cell(numberIdx),
      quantity: cell(quantityIdx),
      finish: cell(finishIdx) || cell(foilIdx),
      language: cell(languageIdx),
    });

    if (fields.length > header.length) {
      fail('The row has more columns than the header.');
      continue;
    }

    if (parseBoolean(cell(proxyIdx)) === true) {
      errors.push({ line, reason: 'Proxy cards are not imported.', excluded: true });
      continue;
    }

    const languageRaw = cell(languageIdx);
    const language = languageRaw ? toLanguageCode(languageRaw) : DEFAULT_SCRYFALL_LANGUAGE;

    // Some apps give the ID of the English printing for a card in another language,
    // so only the set, number and language can identify that card.
    const ignoreId = isOtherApp && language !== DEFAULT_SCRYFALL_LANGUAGE;
    const scryfallIdRaw = ignoreId ? '' : cell(scryfallIdIdx).toLowerCase();
    if (scryfallIdRaw && !SCRYFALL_ID_PATTERN.test(scryfallIdRaw)) {
      fail('Invalid scryfall_id.');
      continue;
    }

    const set = cell(setIdx).toLowerCase();
    const collectorNumber = cell(numberIdx);
    if (!scryfallIdRaw && (!set || !collectorNumber)) {
      fail(
        isOtherApp
          ? `${columns.set} and ${columns.collectorNumber} are required.`
          : 'Set and collector_number are required.',
      );
      continue;
    }

    const quantityRaw = cell(quantityIdx);
    const quantity = Number(quantityRaw);
    if (!/^\d+$/.test(quantityRaw) || quantity < 1 || quantity > IMPORT_MAX_QUANTITY) {
      fail(`Quantity must be a whole number from 1 to ${IMPORT_MAX_QUANTITY}.`);
      continue;
    }

    if (!language) {
      fail(`Unknown language "${languageRaw}".`);
      continue;
    }

    const note = cell(noteIdx).toLowerCase();
    const finish = parseFinish({
      finish: note.includes('foil etched') ? 'etched' : cell(finishIdx),
      foil: cell(foilIdx),
      etched: cell(etchedIdx),
    });
    if ('error' in finish) {
      fail(finish.error);
      continue;
    }

    const name = isOtherApp ? cell(nameIdx) : '';
    rows.push({
      ...(name && { name }),
      ...(setIsName && { setName: cell(setIdx) }),
      ...(note.includes('alternate art') && { alternateArt: true as const }),
      line,
      set: setIsName ? '' : set,
      collectorNumber,
      language,
      finish: finish.value,
      quantity,
      scryfallId: scryfallIdRaw || null,
    });
  }

  return { rows, errors, fatal: null, format, sources };
}

function parseFinish(values: {
  finish: string;
  foil: string;
  etched: string;
}): { value: CardFinish } | { error: string } {
  if (values.finish) {
    const normalized = values.finish.toLowerCase().replace(/[\s_-]+/g, '');
    if (normalized === 'nonfoil' || normalized === 'normal') return { value: 'nonfoil' };
    if (normalized === 'foil' || normalized === 'etched') return { value: normalized };
    return { error: 'Finish must be nonfoil, foil or etched.' };
  }

  const foil = parseBoolean(values.foil);
  const etched = parseBoolean(values.etched);
  if (foil === null || etched === null) {
    return { error: 'Foil and etched must be true or false.' };
  }
  if (foil && etched) return { error: 'A card cannot be foil and etched.' };
  if (etched) return { value: 'etched' };
  if (foil) return { value: 'foil' };
  return { value: 'nonfoil' };
}
