import { SCRYFALL_LANGUAGES, scryfallLanguageLabel } from '../../scryfall/languages';
import { EXPORT_COLUMNS, type ExportRow, exportRowFields } from './exportFormat';
import type { ImportFormat } from './formats';

export type ExportWriter = {
  columns: readonly string[];
  fields: (row: ExportRow) => string[];
  /** Spreadsheet apps need the byte order mark. The files of other apps do not have one. */
  byteOrderMark: boolean;
};

// bindrr does not keep the condition of a card, and the other apps have a value for it.
const CONDITION = 'Near Mint';

/** A language that an app writes in its own way, or else the given default. */
function languageValue(
  language: string,
  values: Record<string, string>,
  other: (code: string) => string,
): string {
  // A wishlist entry for any printing has no language.
  if (!language) return '';
  return values[language] ?? other(language);
}

function languageName(language: string): string {
  if (!language) return '';
  const known = SCRYFALL_LANGUAGES.some((entry) => entry.value === language);
  return known ? scryfallLanguageLabel(language) : language;
}

function byFinish(row: ExportRow, values: { nonfoil: string; foil: string; etched: string }) {
  // A wishlist entry can have the finish `any`. The other apps have no such value.
  if (row.finish === 'foil') return values.foil;
  if (row.finish === 'etched') return values.etched;
  return values.nonfoil;
}

function table(columns: Array<[string, (row: ExportRow) => string]>): ExportWriter {
  return {
    columns: columns.map(([name]) => name),
    fields: (row) => columns.map(([, value]) => value(row)),
    byteOrderMark: false,
  };
}

export const EXPORT_WRITERS: Record<ImportFormat, ExportWriter> = {
  bindrr: { columns: EXPORT_COLUMNS, fields: exportRowFields, byteOrderMark: true },
  manabox: table([
    ['Name', (row) => row.name],
    ['Set code', (row) => row.setCode.toUpperCase()],
    ['Set name', (row) => row.setName],
    ['Collector number', (row) => row.collectorNumber],
    ['Foil', (row) => byFinish(row, { nonfoil: 'normal', foil: 'foil', etched: 'etched' })],
    ['Quantity', (row) => String(row.quantity)],
    ['Scryfall ID', (row) => row.scryfallId ?? ''],
    ['Condition', () => 'near_mint'],
    ['Language', (row) => languageValue(row.language, { zhs: 'zh_CN' }, (code) => code)],
  ]),
  moxfield: table([
    ['Count', (row) => String(row.quantity)],
    ['Tradelist Count', () => '0'],
    ['Name', (row) => row.name],
    ['Edition', (row) => row.setCode.toLowerCase()],
    ['Condition', () => CONDITION],
    ['Language', (row) => languageName(row.language)],
    ['Foil', (row) => byFinish(row, { nonfoil: '', foil: 'foil', etched: 'etched' })],
    ['Collector Number', (row) => row.collectorNumber],
  ]),
  archidekt: table([
    ['Quantity', (row) => String(row.quantity)],
    ['Name', (row) => row.name],
    ['Finish', (row) => byFinish(row, { nonfoil: 'Normal', foil: 'Foil', etched: 'Etched' })],
    ['Condition', () => 'NM'],
    [
      'Language',
      (row) => languageValue(row.language, { ja: 'JP', zhs: 'CS' }, (code) => code.toUpperCase()),
    ],
    ['Edition Name', (row) => row.setName],
    ['Edition Code', (row) => row.setCode.toLowerCase()],
    ['Scryfall ID', (row) => row.scryfallId ?? ''],
    ['Collector Number', (row) => row.collectorNumber],
  ]),
  deckbox: table([
    ['Count', (row) => String(row.quantity)],
    ['Tradelist Count', () => '0'],
    ['Name', (row) => row.name],
    ['Edition', (row) => row.setName],
    // Deckbox marks an alternate art with a note, not with a star after the number.
    ['Card Number', (row) => row.collectorNumber.replace(/★$/, '')],
    ['Condition', () => CONDITION],
    ['Language', (row) => languageName(row.language)],
    ['Foil', (row) => byFinish(row, { nonfoil: '', foil: 'foil', etched: 'foil' })],
    [
      'Printing Note',
      (row) => {
        const note = [
          row.collectorNumber.endsWith('★') && 'Alternate Art',
          byFinish(row, { nonfoil: '', foil: '', etched: 'Foil Etched' }),
        ];
        return note.filter(Boolean).join(' ');
      },
    ],
  ]),
};
