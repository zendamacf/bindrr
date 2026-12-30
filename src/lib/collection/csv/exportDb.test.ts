import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { csvExportResponse } from '@/lib/api/csvExportResponse';
import { db } from '@/lib/db';
import { collection_printings, wishlist_cards } from '@/lib/db/schema';
import { listWishlistForExport } from '@/lib/wishlist/listWishlistForExport';
import {
  cleanupFixture,
  createFixtureTracker,
  type DbFixtureIds,
  insertTestCard,
  insertTestCardSet,
  insertTestCollectionPrinting,
  insertTestCollectionPrintings,
  insertTestPrinting,
  insertTestPrintings,
  insertTestUser,
  insertTestWishlistPrinting,
} from '@/test/db-fixture';
import { listCollectionForExport } from '../listCollectionForExport';
import { buildImportPlan } from './buildImportPlan';
import { commitImportPlan } from './commitImport';
import type { ExportRow } from './exportFormat';

// Every printing is in the database, so a call to Scryfall means the lookup did not match.
vi.mock('@/lib/scryfall/client', () => ({
  scryfallGetCardById: vi.fn(() => {
    throw new Error('Scryfall must not be called');
  }),
  scryfallGetSetByCode: vi.fn(),
  scryfallPrimaryFace: vi.fn(),
  scryfallPricesFromCard: vi.fn(),
}));

let counter = 0;
const unique = () => `${Date.now()}-${++counter}`;

async function collect(batches: AsyncIterable<ExportRow[]>): Promise<ExportRow[]> {
  const rows: ExportRow[] = [];
  for await (const batch of batches) rows.push(...batch);
  return rows;
}

function exportText(batches: AsyncIterable<ExportRow[]>): Promise<string> {
  return csvExportResponse({ kind: 'collection', userId: 0, batches }).text();
}

describe('CSV export database code', () => {
  let ids: DbFixtureIds;

  beforeEach(() => {
    ids = createFixtureTracker();
  });

  afterEach(async () => {
    await cleanupFixture(ids);
  });

  async function fixtureSet() {
    const code = `EX${unique()}`.toUpperCase();
    return insertTestCardSet(ids, { name: 'Export Set', code, released: '2020-01-01' });
  }

  async function fixturePrinting(
    setId: number,
    name: string,
    options: { rarity?: string; language?: string; collectornumber?: string } = {},
  ) {
    const card = await insertTestCard(ids, name);
    const printing = await insertTestPrinting(ids, {
      cardId: card.id,
      cardSetId: setId,
      collectornumber: options.collectornumber ?? '1',
      rarity: options.rarity ?? 'C',
      language: options.language,
      price: '1.00',
      foilprice: '2.00',
      etchedprice: '3.00',
      scryfallId: randomUUID(),
    });
    return { card, printing };
  }

  describe('listCollectionForExport', () => {
    it('gives all rows of the user, with the finish and language', async () => {
      const user = await insertTestUser(ids);
      const other = await insertTestUser(ids);
      const set = await fixtureSet();
      const bolt = await fixturePrinting(set.id, `Bolt, Lightning ${unique()}`, {
        collectornumber: '161',
      });
      const ja = await fixturePrinting(set.id, `Japanese ${unique()}`, {
        language: 'ja',
        collectornumber: '2',
      });

      await insertTestCollectionPrinting(ids, {
        userId: user.id,
        printingId: bolt.printing.id,
        quantity: 3,
      });
      await insertTestCollectionPrinting(ids, {
        userId: user.id,
        printingId: bolt.printing.id,
        quantity: 1,
        foil: true,
      });
      await insertTestCollectionPrinting(ids, {
        userId: user.id,
        printingId: ja.printing.id,
        quantity: 2,
        etched: true,
      });
      await insertTestCollectionPrinting(ids, {
        userId: other.id,
        printingId: bolt.printing.id,
        quantity: 9,
      });

      const rows = await collect(listCollectionForExport(user.id));

      expect(rows).toEqual([
        {
          name: bolt.card.name,
          setCode: set.code,
          setName: 'Export Set',
          collectorNumber: '161',
          quantity: 3,
          language: 'en',
          finish: 'nonfoil',
          scryfallId: bolt.printing.scryfall_id,
        },
        {
          name: bolt.card.name,
          setCode: set.code,
          setName: 'Export Set',
          collectorNumber: '161',
          quantity: 1,
          language: 'en',
          finish: 'foil',
          scryfallId: bolt.printing.scryfall_id,
        },
        {
          name: ja.card.name,
          setCode: set.code,
          setName: 'Export Set',
          collectorNumber: '2',
          quantity: 2,
          language: 'ja',
          finish: 'etched',
          scryfallId: ja.printing.scryfall_id,
        },
      ]);
    });

    it('reads a large collection in batches', async () => {
      const user = await insertTestUser(ids);
      const set = await fixtureSet();
      const card = await insertTestCard(ids, `Batch ${unique()}`);
      const total = 5200;

      const printingRows = [];
      for (let start = 0; start < total; start += 1000) {
        printingRows.push(
          ...(await insertTestPrintings(
            ids,
            Array.from({ length: Math.min(1000, total - start) }, (_, i) => ({
              cardId: card.id,
              cardSetId: set.id,
              collectornumber: String(start + i + 1),
              scryfallId: randomUUID(),
            })),
          )),
        );
      }
      for (let start = 0; start < total; start += 1000) {
        await insertTestCollectionPrintings(
          ids,
          printingRows.slice(start, start + 1000).map((printing) => ({
            userId: user.id,
            printingId: printing.id,
            quantity: 1,
          })),
        );
      }

      const started = Date.now();
      let batches = 0;
      let rows = 0;
      for await (const batch of listCollectionForExport(user.id, {}, 1000)) {
        batches++;
        rows += batch.length;
      }

      expect(rows).toBe(total);
      expect(batches).toBe(6);
      expect(Date.now() - started).toBeLessThan(10_000);
    });
  });

  describe('listWishlistForExport', () => {
    it('gives specific printings first, then entries for any printing', async () => {
      const user = await insertTestUser(ids);
      const set = await fixtureSet();
      const specific = await fixturePrinting(set.id, `Wanted ${unique()}`, { rarity: 'R' });
      const anyCard = await insertTestCard(ids, `Wanted Any ${unique()}`);

      await insertTestWishlistPrinting(ids, {
        userId: user.id,
        printingId: specific.printing.id,
        quantity: 2,
        finish: 'any',
      });
      await db
        .insert(wishlist_cards)
        .values({ user_id: user.id, card_id: anyCard.id, finish: 'foil', quantity: 4 });

      expect(await collect(listWishlistForExport(user.id))).toEqual([
        {
          name: specific.card.name,
          setCode: set.code,
          setName: 'Export Set',
          collectorNumber: '1',
          quantity: 2,
          language: 'en',
          finish: 'any',
          scryfallId: specific.printing.scryfall_id,
        },
        {
          name: anyCard.name,
          setCode: '',
          setName: '',
          collectorNumber: '',
          quantity: 4,
          language: '',
          finish: 'foil',
          scryfallId: null,
        },
      ]);

      const names = async (filters: Parameters<typeof listWishlistForExport>[1]) =>
        (await collect(listWishlistForExport(user.id, filters))).map((row) => row.name);

      // A set or rarity filter removes entries for any printing, because they have no set.
      expect(await names({ filterSet: set.id })).toEqual([specific.card.name]);
      expect(await names({ filterRarity: 'R' })).toEqual([specific.card.name]);
      // Search and finish filters apply to both kinds of entry.
      expect(await names({ filterSearch: 'wanted any' })).toEqual([anyCard.name]);
      expect(await names({ filterFinish: 'foil' })).toEqual([anyCard.name]);
      expect(await names({ filterFinish: 'any' })).toEqual([specific.card.name]);
    });
  });

  it('imports an export into an empty collection with the same quantities and finishes', async () => {
    const source = await insertTestUser(ids);
    const target = await insertTestUser(ids);
    const set = await fixtureSet();
    const a = await fixturePrinting(set.id, `Round, "Trip" ${unique()}`);
    const b = await fixturePrinting(set.id, `Round Trip JA ${unique()}`, {
      language: 'ja',
      collectornumber: '7b',
    });

    const owned = [
      { printingId: a.printing.id, quantity: 3 },
      { printingId: a.printing.id, quantity: 2, foil: true },
      { printingId: b.printing.id, quantity: 5, etched: true },
    ];
    for (const row of owned) {
      await insertTestCollectionPrinting(ids, { userId: source.id, ...row });
    }

    const text = await exportText(listCollectionForExport(source.id));
    const plan = await buildImportPlan(text, target.id);
    expect(plan.fatal).toBeNull();
    expect(plan.errors).toEqual([]);

    const summary = await commitImportPlan(plan, target.id);
    expect(summary).toMatchObject({ added: 3, failed: 0, copiesAdded: 10 });

    const snapshot = async (userId: number) =>
      (
        await db
          .select({
            printingId: collection_printings.printing_id,
            quantity: collection_printings.quantity,
            foil: collection_printings.foil,
            etched: collection_printings.etched,
          })
          .from(collection_printings)
          .where(eq(collection_printings.user_id, userId))
      ).sort((x, y) =>
        `${x.printingId}:${x.foil}:${x.etched}`.localeCompare(
          `${y.printingId}:${y.foil}:${y.etched}`,
        ),
      );

    expect(await snapshot(target.id)).toEqual(await snapshot(source.id));
  });
});
