import { isScryfallLanguageCode, SCRYFALL_LANGUAGES } from '../../scryfall/languages';

export const IMPORT_FORMATS = ['bindrr', 'manabox', 'moxfield', 'archidekt', 'deckbox'] as const;

export type ImportFormat = (typeof IMPORT_FORMATS)[number];

export function isImportFormat(value: unknown): value is ImportFormat {
  return (IMPORT_FORMATS as readonly unknown[]).includes(value);
}

type ColumnKey =
  | 'set'
  | 'collectorNumber'
  | 'quantity'
  | 'language'
  | 'finish'
  | 'foil'
  | 'etched'
  | 'scryfallId'
  | 'name'
  | 'proxy'
  | 'note';

export type FormatDefinition = {
  label: string;
  /** Column names as the app writes them. Matching ignores case, spaces and hyphens. */
  columns: Partial<Record<ColumnKey, string>> &
    Record<'set' | 'collectorNumber' | 'quantity', string>;
  /** Columns that only this format has, together. Used to detect the format. */
  signature: string[];
  /** The set column holds the name of the set, not its code. */
  setIsName?: boolean;
  /** More help for a file that does not have the required columns. */
  missingColumnsHint?: string;
  /** Returns the Scryfall language code, or null if the value is not known. */
  toLanguageCode: (value: string) => string | null;
};

function fromScryfallCode(value: string, aliases: Record<string, string> = {}): string | null {
  const normalized = value.toLowerCase();
  const code = aliases[normalized] ?? normalized;
  return isScryfallLanguageCode(code) ? code : null;
}

function fromLanguageName(value: string): string | null {
  const normalized = value.toLowerCase();
  return (
    SCRYFALL_LANGUAGES.find((language) => language.label.toLowerCase() === normalized)?.value ??
    null
  );
}

export const FORMATS: Record<ImportFormat, FormatDefinition> = {
  bindrr: {
    label: 'bindrr',
    columns: {
      set: 'set',
      collectorNumber: 'collector_number',
      quantity: 'quantity',
      language: 'language',
      finish: 'finish',
      foil: 'foil',
      etched: 'etched',
      scryfallId: 'scryfall_id',
    },
    signature: ['set', 'collector_number', 'quantity'],
    toLanguageCode: (value) => fromScryfallCode(value),
  },
  manabox: {
    label: 'ManaBox',
    columns: {
      set: 'Set code',
      collectorNumber: 'Collector number',
      quantity: 'Quantity',
      language: 'Language',
      // The `Foil` column holds normal, foil or etched.
      finish: 'Foil',
      scryfallId: 'Scryfall ID',
      name: 'Name',
      proxy: 'Proxy',
    },
    signature: ['Set code', 'Collector number', 'Foil'],
    toLanguageCode: (value) => fromScryfallCode(value, { zh_cn: 'zhs' }),
  },
  moxfield: {
    label: 'Moxfield',
    columns: {
      set: 'Edition',
      collectorNumber: 'Collector Number',
      quantity: 'Count',
      language: 'Language',
      // The `Foil` column is empty, foil or etched.
      finish: 'Foil',
      name: 'Name',
      proxy: 'Proxy',
    },
    signature: ['Count', 'Edition', 'Collector Number'],
    toLanguageCode: fromLanguageName,
  },
  archidekt: {
    label: 'Archidekt',
    columns: {
      set: 'Edition Code',
      collectorNumber: 'Collector Number',
      quantity: 'Quantity',
      language: 'Language',
      finish: 'Finish',
      scryfallId: 'Scryfall ID',
      name: 'Name',
    },
    signature: ['Quantity', 'Edition Code', 'Finish'],
    toLanguageCode: (value) => fromScryfallCode(value, { jp: 'ja', cs: 'zhs' }),
  },
  deckbox: {
    label: 'Deckbox',
    columns: {
      set: 'Edition',
      collectorNumber: 'Card Number',
      quantity: 'Count',
      language: 'Language',
      // The `Foil` column is empty or foil. An etched card has a note too.
      finish: 'Foil',
      name: 'Name',
      note: 'Printing Note',
    },
    // Also matches a Deckbox list export, so that the user sees which columns are missing.
    // It is the last format, after all formats that have more specific columns.
    signature: ['Count', 'Name'],
    setIsName: true,
    missingColumnsHint: 'Export your Deckbox inventory with these columns, not a list or deck.',
    toLanguageCode: fromLanguageName,
  },
};

export function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

/** Finds the format from the normalized header. An unknown header is read as bindrr. */
export function detectFormat(header: string[]): ImportFormat {
  const match = IMPORT_FORMATS.find((format) =>
    FORMATS[format].signature.every((column) => header.includes(normalizeHeader(column))),
  );
  return match ?? 'bindrr';
}
