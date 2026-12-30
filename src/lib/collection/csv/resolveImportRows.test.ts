import { describe, expect, it, vi } from 'vitest';
import type { ScryfallCard } from '@/lib/scryfall/client';
import type { ImportRow } from './parseImportRows';
import {
  type DbPrintingMatch,
  lookupKeyForRow,
  type ResolveDeps,
  resolveImportRows,
} from './resolveImportRows';

function row(overrides: Partial<ImportRow> = {}): ImportRow {
  return {
    line: 2,
    set: 'lea',
    collectorNumber: '232',
    language: 'en',
    finish: 'nonfoil',
    quantity: 1,
    scryfallId: null,
    ...overrides,
  };
}

function card(overrides: Partial<ScryfallCard> = {}): ScryfallCard {
  return {
    id: '0000579f-7b35-4ed3-b44c-db2a538066fe',
    name: 'Sol Ring',
    set: 'lea',
    set_name: 'Alpha',
    collector_number: '232',
    lang: 'en',
    finishes: ['nonfoil'],
    ...overrides,
  };
}

function stored(overrides: Partial<DbPrintingMatch> = {}): DbPrintingMatch {
  return {
    printingId: 7,
    scryfallId: '0000579f-7b35-4ed3-b44c-db2a538066fe',
    name: 'Sol Ring',
    setCode: 'LEA',
    collectorNumber: '232',
    language: 'en',
    price: '100',
    foilprice: null,
    etchedprice: null,
    ...overrides,
  };
}

function deps(overrides: Partial<ResolveDeps> = {}): ResolveDeps {
  return {
    findStoredPrintings: vi.fn().mockResolvedValue(new Map()),
    fetchByIdentifiers: vi.fn().mockResolvedValue([]),
    fetchBySetNumberLang: vi.fn().mockResolvedValue(null),
    listSets: vi.fn().mockResolvedValue([{ object: 'set', code: 'lea', name: 'Alpha' }]),
    searchPrintings: vi.fn().mockResolvedValue([]),
    ...overrides,
  };
}

describe('resolveImportRows', () => {
  it('does not refuse the finish of a corrected line', async () => {
    const id = stored().scryfallId;
    const rows = [
      row({ finish: 'foil', scryfallId: id, corrected: true }),
      row({ line: 3, finish: 'foil', scryfallId: id }),
    ];
    const d = deps({
      findStoredPrintings: vi.fn().mockResolvedValue(new Map([[`id:${id}`, stored()]])),
    });

    const [corrected, fromFile] = await resolveImportRows(rows, d);

    expect(corrected).toHaveProperty('printing');
    expect(fromFile).toHaveProperty('error');
  });

  it('accepts a name without its accents', async () => {
    const r = row({ name: 'Lim-Dul’s Vault' });
    const d = deps({
      findStoredPrintings: vi
        .fn()
        .mockResolvedValue(new Map([[lookupKeyForRow(r), stored({ name: "Lim-Dûl's Vault" })]])),
    });

    const [result] = await resolveImportRows([r], d);

    expect(result).toHaveProperty('printing');
  });

  it('rejects a row when the found card has another name', async () => {
    const r = row({ set: 'lea', collectorNumber: '162', name: 'Lightning Bolt' });
    const d = deps({
      findStoredPrintings: vi
        .fn()
        .mockResolvedValue(new Map([[lookupKeyForRow(r), stored({ name: 'Mana Flare' })]])),
    });

    const [result] = await resolveImportRows([r], d);

    expect(result).toMatchObject({ error: expect.stringContaining('not Lightning Bolt') });
  });

  it('accepts other ways to write the faces of a card', async () => {
    const names = ['Fire // Ice', 'fire / ice', 'Fire'];
    const rows = names.map((name) => row({ name }));
    const d = deps({
      findStoredPrintings: vi
        .fn()
        .mockResolvedValue(new Map([[lookupKeyForRow(rows[0]), stored({ name: 'Fire // Ice' })]])),
    });

    const results = await resolveImportRows(rows, d);

    expect(results.every((result) => 'printing' in result)).toBe(true);
  });

  it('uses stored printings and does not call Scryfall', async () => {
    const r = row();
    const d = deps({
      findStoredPrintings: vi.fn().mockResolvedValue(new Map([[lookupKeyForRow(r), stored()]])),
    });

    const [result] = await resolveImportRows([r], d);

    expect(result).toMatchObject({ printing: { printingId: 7, name: 'Sol Ring' } });
    expect(d.fetchByIdentifiers).not.toHaveBeenCalled();
  });

  it('asks Scryfall for printings that are not stored, one time for each unique printing', async () => {
    const d = deps({ fetchByIdentifiers: vi.fn().mockResolvedValue([card()]) });

    const results = await resolveImportRows([row({ line: 2 }), row({ line: 3 })], d);

    expect(d.fetchByIdentifiers).toHaveBeenCalledTimes(1);
    expect(d.fetchByIdentifiers).toHaveBeenCalledWith([{ set: 'lea', collector_number: '232' }]);
    expect(results.every((result) => 'printing' in result)).toBe(true);
  });

  it('looks up non-English printings one at a time', async () => {
    const d = deps({
      fetchBySetNumberLang: vi.fn().mockResolvedValue(card({ lang: 'ja' })),
    });

    const [result] = await resolveImportRows([row({ language: 'ja' })], d);

    expect(d.fetchBySetNumberLang).toHaveBeenCalledWith('lea', '232', 'ja');
    expect(d.fetchByIdentifiers).not.toHaveBeenCalled();
    expect(result).toMatchObject({ printing: { language: 'ja' } });
  });

  it('looks up rows by Scryfall ID', async () => {
    const id = '0000579f-7b35-4ed3-b44c-db2a538066fe';
    const d = deps({ fetchByIdentifiers: vi.fn().mockResolvedValue([card()]) });

    const [result] = await resolveImportRows([row({ scryfallId: id })], d);

    expect(d.fetchByIdentifiers).toHaveBeenCalledWith([{ id }]);
    expect(result).toMatchObject({ printing: { scryfallId: id } });
  });

  it('gives an error for cards that cannot be found', async () => {
    const [result] = await resolveImportRows([row()], deps());
    expect(result).toMatchObject({ error: expect.stringContaining('Card not found') });
  });

  it('gives an error when the finish is not available', async () => {
    const [result] = await resolveImportRows(
      [row({ finish: 'foil' })],
      deps({ fetchByIdentifiers: vi.fn().mockResolvedValue([card()]) }),
    );
    expect(result).toMatchObject({ error: expect.stringContaining('not available') });
  });

  it('splits Scryfall requests into batches of 75', async () => {
    const rows = Array.from({ length: 80 }, (_, i) =>
      row({ line: i + 2, collectorNumber: `${i}` }),
    );
    const d = deps({ fetchByIdentifiers: vi.fn().mockResolvedValue([]) });
    const progress = vi.fn();

    await resolveImportRows(rows, d, progress);

    expect(d.fetchByIdentifiers).toHaveBeenCalledTimes(2);
    expect(progress).toHaveBeenLastCalledWith({ stage: 'scryfall', done: 80, total: 80 });
  });
});

describe('resolveImportRows with set names', () => {
  it('uses the database ID of a stored printing that the search found', async () => {
    const found = card({ name: 'Lightning Bolt', collector_number: '161' });
    const d = deps({
      searchPrintings: vi.fn().mockResolvedValue([found]),
      findStoredPrintings: vi
        .fn()
        .mockImplementation(async (keys: { key: string }[]) =>
          keys[0].key === `id:${found.id}`
            ? new Map([[keys[0].key, stored({ printingId: 42 })]])
            : new Map(),
        ),
    });

    const [result] = await resolveImportRows(
      [row({ set: '', setName: 'Alpha', name: 'Lightning Bolt', collectorNumber: '162' })],
      d,
    );

    expect(result).toMatchObject({ printing: { printingId: 42 } });
  });

  it('counts the name searches as their own stage', async () => {
    const onProgress = vi.fn();

    await resolveImportRows(
      [row({ set: '', setName: 'Alpha', name: 'Lightning Bolt' })],
      deps(),
      onProgress,
    );

    expect(onProgress).toHaveBeenLastCalledWith({ stage: 'search', done: 1, total: 1 });
  });

  it('sends no more requests after the signal aborts', async () => {
    const d = deps();

    await expect(resolveImportRows([row()], d, undefined, AbortSignal.abort())).rejects.toThrow();
    expect(d.fetchByIdentifiers).not.toHaveBeenCalled();
  });

  const deckbox = (overrides: Partial<ImportRow> = {}) =>
    row({ set: '', setName: 'Alpha', name: 'Lightning Bolt', ...overrides });
  const bolt = card({ name: 'Lightning Bolt', collector_number: '161' });

  it('searches by name when the number is of another card', async () => {
    const d = deps({
      fetchByIdentifiers: vi
        .fn()
        .mockResolvedValue([card({ name: 'Mana Flare', collector_number: '162' })]),
      searchPrintings: vi.fn().mockResolvedValue([bolt]),
    });

    const [result] = await resolveImportRows([deckbox({ collectorNumber: '162' })], d);

    expect(d.searchPrintings).toHaveBeenCalledWith('!"Lightning Bolt" set:lea', 'en');
    expect(result).toMatchObject({ printing: { collectorNumber: '161' } });
  });

  it('reports a name that has more than one printing in the set', async () => {
    const d = deps({ searchPrintings: vi.fn().mockResolvedValue([bolt, bolt]) });

    const [result] = await resolveImportRows([deckbox()], d);

    expect(result).toMatchObject({ error: expect.stringContaining('2 printings') });
  });

  it('reports a card that the search does not find', async () => {
    const [result] = await resolveImportRows([deckbox()], deps());
    expect(result).toMatchObject({ error: expect.stringContaining('Card not found') });
  });

  it('reports an unknown set without a lookup', async () => {
    const d = deps();

    const [result] = await resolveImportRows([deckbox({ setName: 'Nope' })], d);

    expect(result).toMatchObject({ error: 'Unknown set "Nope".' });
    expect(d.searchPrintings).not.toHaveBeenCalled();
    expect(d.fetchByIdentifiers).not.toHaveBeenCalled();
  });

  it('looks up alternate art with a star and does not search for the usual art', async () => {
    const d = deps();

    await resolveImportRows([deckbox({ collectorNumber: '74', alternateArt: true })], d);

    expect(d.fetchByIdentifiers).toHaveBeenCalledWith([{ set: 'lea', collector_number: '74★' }]);
    expect(d.searchPrintings).not.toHaveBeenCalled();
  });
});
