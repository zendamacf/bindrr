import type { ScryfallCard, ScryfallSet } from '@/lib/scryfall/client';
import type { ImportRow } from './parseImportRows';

// Deckbox files name the set and have no set code or card ID. Its collector numbers
// are not always the same as the Scryfall numbers.

export type PreparedRow = { row: ImportRow; error?: string };

/** Gives each row that has a set name the Scryfall set code. */
export async function addSetCodes(
  rows: ImportRow[],
  listSets: () => Promise<ScryfallSet[]>,
): Promise<PreparedRow[]> {
  if (!rows.some((row) => row.setName)) return rows.map((row) => ({ row }));

  const codes = new Map(
    (await listSets()).map((set) => [set.name.toLowerCase(), set.code.toLowerCase()]),
  );

  return rows.map((row) => {
    if (!row.setName) return { row };
    const set = codes.get(row.setName.toLowerCase());
    if (!set) return { row, error: `Unknown set "${row.setName}".` };
    // Scryfall marks an alternate art with a star after the number.
    const collectorNumber = row.alternateArt ? `${row.collectorNumber}★` : row.collectorNumber;
    return { row: { ...row, set, collectorNumber } };
  });
}

/** A Scryfall query for all printings of one card in one set. */
export function nameInSetQuery(name: string, setCode: string): string {
  const quote = name.includes('"') ? "'" : '"';
  return `!${quote}${name}${quote} set:${setCode}`;
}

export type NameMatch = { card: ScryfallCard } | { error: string };

/** A search by name is only good when it finds one printing. */
export function pickOnlyPrinting(cards: ScryfallCard[], row: ImportRow): NameMatch {
  const set = row.set.toUpperCase();
  if (cards.length === 1) return { card: cards[0] };
  if (cards.length === 0) {
    return { error: `Card not found: ${row.name} in set ${set}, language ${row.language}.` };
  }
  return {
    error: `${row.name} has ${cards.length} printings in set ${set}, and number ${row.collectorNumber} does not identify one.`,
  };
}
