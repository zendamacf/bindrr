import { and, asc, eq, gt, ilike } from 'drizzle-orm';
import {
  batchesById,
  EXPORT_BATCH_SIZE,
  type ExportFilters,
  type ExportRow,
} from '@/lib/collection/csv/exportFormat';
import { db } from '@/lib/db';
import { card_sets, cards, printings, wishlist_cards, wishlist_printings } from '@/lib/db/schema';
import { normalizeScryfallLanguageCode } from '@/lib/scryfall/languages';
import type { WishlistFinish } from './finish';
import { buildWishlistWhere } from './getWishlist';

export type WishlistExportFilters = ExportFilters & { filterFinish?: WishlistFinish };

export async function* listWishlistForExport(
  userId: number,
  filters: WishlistExportFilters = {},
  batchSize: number = EXPORT_BATCH_SIZE,
): AsyncGenerator<ExportRow[]> {
  const where = buildWishlistWhere({ userId, ...filters });

  yield* batchesById(
    (afterId, limit) =>
      db
        .select({
          id: wishlist_printings.id,
          name: cards.name,
          setCode: card_sets.code,
          setName: card_sets.name,
          collectorNumber: printings.collectornumber,
          quantity: wishlist_printings.quantity,
          language: printings.language,
          finish: wishlist_printings.finish,
          scryfallId: printings.scryfall_id,
        })
        .from(wishlist_printings)
        .innerJoin(printings, eq(wishlist_printings.printing_id, printings.id))
        .innerJoin(cards, eq(printings.card_id, cards.id))
        .innerJoin(card_sets, eq(printings.card_set_id, card_sets.id))
        .where(and(where, gt(wishlist_printings.id, afterId)))
        .orderBy(asc(wishlist_printings.id))
        .limit(limit),
    ({ id: _id, ...row }) => ({ ...row, language: normalizeScryfallLanguageCode(row.language) }),
    batchSize,
  );

  // Entries for any printing have no set or rarity, so they can never match those filters.
  if (filters.filterSet != null || filters.filterRarity) return;

  const conditions = [eq(wishlist_cards.user_id, userId)];
  if (filters.filterSearch?.trim()) {
    conditions.push(ilike(cards.name, `%${filters.filterSearch.trim()}%`));
  }
  if (filters.filterFinish) {
    conditions.push(eq(wishlist_cards.finish, filters.filterFinish));
  }

  yield* batchesById(
    (afterId, limit) =>
      db
        .select({
          id: wishlist_cards.id,
          name: cards.name,
          quantity: wishlist_cards.quantity,
          finish: wishlist_cards.finish,
        })
        .from(wishlist_cards)
        .innerJoin(cards, eq(wishlist_cards.card_id, cards.id))
        .where(and(...conditions, gt(wishlist_cards.id, afterId)))
        .orderBy(asc(wishlist_cards.id))
        .limit(limit),
    (row) => ({
      name: row.name,
      setCode: '',
      setName: '',
      collectorNumber: '',
      quantity: row.quantity,
      language: '',
      finish: row.finish,
      scryfallId: null,
    }),
    batchSize,
  );
}
