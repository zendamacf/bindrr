import { and, asc, eq, gt } from 'drizzle-orm';
import { db } from '@/lib/db';
import { card_sets, cards, collection_printings, printings } from '@/lib/db/schema';
import { normalizeScryfallLanguageCode } from '@/lib/scryfall/languages';
import { batchesById, EXPORT_BATCH_SIZE, type ExportFilters } from './csv/exportFormat';
import { finishFromFlags } from './finish';
import { buildCollectionWhere } from './getCollection';

export function listCollectionForExport(
  userId: number,
  filters: ExportFilters = {},
  batchSize: number = EXPORT_BATCH_SIZE,
) {
  const where = buildCollectionWhere(userId, filters);

  return batchesById(
    (afterId, limit) =>
      db
        .select({
          id: collection_printings.id,
          name: cards.name,
          setCode: card_sets.code,
          setName: card_sets.name,
          collectorNumber: printings.collectornumber,
          quantity: collection_printings.quantity,
          language: printings.language,
          foil: collection_printings.foil,
          etched: collection_printings.etched,
          scryfallId: printings.scryfall_id,
        })
        .from(collection_printings)
        .innerJoin(printings, eq(collection_printings.printing_id, printings.id))
        .innerJoin(cards, eq(printings.card_id, cards.id))
        .innerJoin(card_sets, eq(printings.card_set_id, card_sets.id))
        .where(and(where, gt(collection_printings.id, afterId)))
        .orderBy(asc(collection_printings.id))
        .limit(limit),
    (row) => ({
      name: row.name,
      setCode: row.setCode,
      setName: row.setName,
      collectorNumber: row.collectorNumber,
      quantity: row.quantity,
      language: normalizeScryfallLanguageCode(row.language),
      finish: finishFromFlags(row.foil, row.etched),
      scryfallId: row.scryfallId,
    }),
    batchSize,
  );
}
