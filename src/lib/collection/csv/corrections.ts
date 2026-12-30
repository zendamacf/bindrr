import { CARD_FINISHES, type CardFinish } from '../finish';
import {
  IMPORT_MAX_QUANTITY,
  IMPORT_MAX_ROWS,
  type ImportRow,
  type ParseImportResult,
  SCRYFALL_ID_PATTERN,
} from './parseImportRows';

/** The user's answer to a line with a problem: the printing that the line means. */
export type ImportCorrection = {
  line: number;
  scryfallId: string;
  finish: CardFinish;
  quantity: number;
};

function isCorrection(value: unknown): value is ImportCorrection {
  if (typeof value !== 'object' || value === null) return false;
  const { line, scryfallId, finish, quantity } = value as Record<string, unknown>;
  return (
    Number.isInteger(line) &&
    typeof scryfallId === 'string' &&
    SCRYFALL_ID_PATTERN.test(scryfallId) &&
    (CARD_FINISHES as readonly unknown[]).includes(finish) &&
    Number.isInteger(quantity) &&
    (quantity as number) >= 1 &&
    (quantity as number) <= IMPORT_MAX_QUANTITY
  );
}

export function isCorrectionList(value: unknown): value is ImportCorrection[] {
  return (
    Array.isArray(value) &&
    value.length <= IMPORT_MAX_ROWS &&
    value.every(isCorrection) &&
    new Set(value.map((item) => item.line)).size === value.length
  );
}

/**
 * Replaces the lines that the user corrected. A corrected line has a card ID, so the
 * values in the file are not used. A line that is not in the file, or that is left out
 * on purpose, is ignored.
 */
export function applyCorrections(
  parsed: ParseImportResult,
  corrections: ImportCorrection[],
): Pick<ParseImportResult, 'rows' | 'errors'> {
  const excluded = new Set(parsed.errors.filter((e) => e.excluded).map((e) => e.line));
  const byLine = new Map(
    corrections
      .filter((item) => parsed.sources.has(item.line) && !excluded.has(item.line))
      .map((item) => [item.line, item]),
  );
  const corrected: ImportRow[] = [...byLine.values()].map((item) => ({
    line: item.line,
    set: '',
    collectorNumber: '',
    language: '',
    finish: item.finish,
    quantity: item.quantity,
    scryfallId: item.scryfallId,
    corrected: true,
  }));

  return {
    rows: [...parsed.rows.filter((row) => !byLine.has(row.line)), ...corrected],
    errors: parsed.errors.filter((error) => !byLine.has(error.line)),
  };
}
