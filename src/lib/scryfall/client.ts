import { DEFAULT_SCRYFALL_LANGUAGE } from './languages';
import { retryAfterMsFromHeader, ScryfallRateLimitError } from './throttle';

/** Scryfall rejects generic library User-Agent strings with HTTP 400. */
export const SCRYFALL_USER_AGENT = 'Bindrr/2.1.0';

function scryfallRequestHeaders(extra?: Record<string, string>): HeadersInit {
  return {
    accept: 'application/json',
    'User-Agent': SCRYFALL_USER_AGENT,
    ...extra,
  };
}

export type ScryfallCard = {
  id: string;
  name: string;
  set: string;
  set_name: string;
  collector_number: string;
  lang: string;
  released_at?: string;
  rarity?: string;
  tcgplayer_id?: number | null;
  multiverse_ids?: number[];
  cmc?: number;
  type_line?: string;
  mana_cost?: string | null;
  colors?: string[];
  finishes?: string[];
  prices?: {
    usd?: string | null;
    usd_foil?: string | null;
    usd_etched?: string | null;
  };
  image_uris?: {
    normal?: string;
  };
  oracle_text?: string | null;
  flavor_text?: string | null;
  artist?: string | null;
  scryfall_uri?: string;
  card_faces?: Array<{
    name?: string;
    mana_cost?: string | null;
    type_line?: string;
    oracle_text?: string | null;
    flavor_text?: string | null;
    cmc?: number;
    colors?: string[];
    image_uris?: {
      normal?: string;
    };
  }>;
};

export type ScryfallCardFace = NonNullable<ScryfallCard['card_faces']>[number];

export type ScryfallSet = {
  object: 'set';
  code: string;
  name: string;
  released_at?: string;
  icon_svg_uri?: string;
};

export async function scryfallGetSetByCode(setCode: string): Promise<ScryfallSet> {
  const code = setCode.trim().toLowerCase();
  const res = await fetch(`https://api.scryfall.com/sets/${encodeURIComponent(code)}`, {
    headers: scryfallRequestHeaders(),
  });
  if (!res.ok) {
    console.error(await res.json());
    throw new Error('Scryfall get set failed');
  }
  return (await res.json()) as ScryfallSet;
}

export async function scryfallListSets(): Promise<ScryfallSet[]> {
  const res = await fetch('https://api.scryfall.com/sets', {
    headers: scryfallRequestHeaders(),
  });
  if (res.status === 429) {
    throw new ScryfallRateLimitError(retryAfterMsFromHeader(res.headers.get('retry-after')));
  }
  if (!res.ok) {
    console.error(await res.json());
    throw new Error('Scryfall list sets failed');
  }
  return ((await res.json()) as { data: ScryfallSet[] }).data;
}

type ScryfallSearchResponse = {
  object: 'list';
  total_cards: number;
  has_more: boolean;
  data: ScryfallCard[];
  code?: string;
};

export async function scryfallSearchPrints(
  query: string,
  options?: { lang?: string },
): Promise<ScryfallCard[]> {
  const lang = options?.lang ?? DEFAULT_SCRYFALL_LANGUAGE;
  const url = new URL('https://api.scryfall.com/cards/search');
  url.searchParams.set('q', `${query} lang:${lang}`);
  url.searchParams.set('unique', 'prints');

  const res = await fetch(url, {
    headers: scryfallRequestHeaders(),
  });

  // Scryfall returns 404 for not_found queries; treat as empty results.
  if (res.status === 404) return [];
  if (res.status === 429) {
    throw new ScryfallRateLimitError(retryAfterMsFromHeader(res.headers.get('retry-after')));
  }
  if (!res.ok) {
    console.error(await res.json());
    throw new Error('Scryfall search failed');
  }

  const body = (await res.json()) as ScryfallSearchResponse;
  if (body.code === 'not_found') return [];
  return body.data ?? [];
}

function normalizeScryfallCardId(id: string): string {
  const normalized = id.trim().toLowerCase();
  // Scryfall card IDs are UUIDs.
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(normalized)
  ) {
    throw new Error('Invalid Scryfall card id');
  }
  return normalized;
}

export async function scryfallGetCardById(id: string): Promise<ScryfallCard> {
  const cardId = normalizeScryfallCardId(id);
  const url = new URL(`https://api.scryfall.com/cards/${encodeURIComponent(cardId)}`);
  const res = await fetch(url, {
    headers: scryfallRequestHeaders(),
  });
  if (!res.ok) {
    console.error(await res.json());
    throw new Error('Scryfall get card failed');
  }
  return (await res.json()) as ScryfallCard;
}

/** Max identifiers per POST /cards/collection (Scryfall API limit). */
export const SCRYFALL_COLLECTION_BATCH_SIZE = 75;

/** Minimum delay between collection requests (2 req/s rate limit). */
export const SCRYFALL_COLLECTION_MIN_INTERVAL_MS = 500;

type ScryfallCollectionResponse = {
  object: 'list';
  data: ScryfallCard[];
  not_found?: unknown[];
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function scryfallFetchCollectionBatch(
  scryfallIds: string[],
  options?: { fetchImpl?: typeof fetch },
): Promise<ScryfallCard[]> {
  if (scryfallIds.length === 0) return [];
  if (scryfallIds.length > SCRYFALL_COLLECTION_BATCH_SIZE) {
    throw new Error(`Scryfall collection batch exceeds ${SCRYFALL_COLLECTION_BATCH_SIZE} cards`);
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const res = await fetchImpl('https://api.scryfall.com/cards/collection', {
    method: 'POST',
    headers: scryfallRequestHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({
      identifiers: scryfallIds.map((id) => ({ id })),
    }),
  });

  if (!res.ok) {
    console.error(await res.json());
    throw new Error('Scryfall collection fetch failed');
  }

  const body = (await res.json()) as ScryfallCollectionResponse;
  return body.data ?? [];
}

export async function scryfallFetchCollection(
  scryfallIds: string[],
  options?: { delayMs?: number; fetchImpl?: typeof fetch },
): Promise<ScryfallCard[]> {
  if (scryfallIds.length === 0) return [];

  const delayMs = options?.delayMs ?? SCRYFALL_COLLECTION_MIN_INTERVAL_MS;
  const cards: ScryfallCard[] = [];

  for (let offset = 0; offset < scryfallIds.length; offset += SCRYFALL_COLLECTION_BATCH_SIZE) {
    if (offset > 0) await sleep(delayMs);

    const chunk = scryfallIds.slice(offset, offset + SCRYFALL_COLLECTION_BATCH_SIZE);
    cards.push(...(await scryfallFetchCollectionBatch(chunk, options)));
  }

  return cards;
}

export type ScryfallIdentifier = { id: string } | { set: string; collector_number: string };

/**
 * Fetches cards by Scryfall ID or by set and collector number (max 75 per call).
 * Cards that Scryfall cannot find are not in the result.
 * A set and collector number gives the English printing.
 */
export async function scryfallFetchCollectionByIdentifiers(
  identifiers: ScryfallIdentifier[],
  options?: { fetchImpl?: typeof fetch },
): Promise<ScryfallCard[]> {
  if (identifiers.length === 0) return [];
  if (identifiers.length > SCRYFALL_COLLECTION_BATCH_SIZE) {
    throw new Error(`Scryfall collection batch exceeds ${SCRYFALL_COLLECTION_BATCH_SIZE} cards`);
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const res = await fetchImpl('https://api.scryfall.com/cards/collection', {
    method: 'POST',
    headers: scryfallRequestHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({ identifiers }),
  });

  if (res.status === 429) {
    throw new ScryfallRateLimitError(retryAfterMsFromHeader(res.headers.get('retry-after')));
  }
  if (!res.ok) {
    console.error(await res.json());
    throw new Error('Scryfall collection fetch failed');
  }

  const body = (await res.json()) as ScryfallCollectionResponse;
  return body.data ?? [];
}

/** Gets one printing by set, collector number and language. Returns null if it does not exist. */
export async function scryfallGetCardBySetNumberLang(
  setCode: string,
  collectorNumber: string,
  lang: string,
  options?: { fetchImpl?: typeof fetch },
): Promise<ScryfallCard | null> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const path = [setCode.trim().toLowerCase(), collectorNumber.trim(), lang.trim().toLowerCase()]
    .map(encodeURIComponent)
    .join('/');
  const res = await fetchImpl(`https://api.scryfall.com/cards/${path}`, {
    headers: scryfallRequestHeaders(),
  });
  if (res.status === 404) return null;
  if (res.status === 429) {
    throw new ScryfallRateLimitError(retryAfterMsFromHeader(res.headers.get('retry-after')));
  }
  if (!res.ok) {
    console.error(await res.json());
    throw new Error('Scryfall get card failed');
  }
  return (await res.json()) as ScryfallCard;
}

export function scryfallPricesFromCard(card: ScryfallCard) {
  return {
    price: card.prices?.usd ?? null,
    foilprice: card.prices?.usd_foil ?? null,
    etchedprice: card.prices?.usd_etched ?? null,
  };
}

export function scryfallImageUrl(card: ScryfallCard): string | null {
  if (card.image_uris?.normal) return card.image_uris.normal;
  if (card.card_faces?.[0]?.image_uris?.normal) return card.card_faces[0].image_uris.normal;
  return null;
}

/** Normal-size front image from a Scryfall printing id (when full card JSON is not available). */
export function scryfallPrintingImageUrl(scryfallId: string | null): string | null {
  if (!scryfallId) return null;
  return `https://cards.scryfall.io/normal/front/${scryfallId[0]}/${scryfallId[1]}/${scryfallId}.jpg`;
}

/**
 * Fallback when `card_sets.symbol_svg_uri` is missing (code alone is not always correct).
 * @deprecated Prefer stored {@link ScryfallSet.icon_svg_uri} from the database.
 */
export function scryfallSetSymbolUrl(setCode: string | null): string | null {
  const code = setCode?.trim().toLowerCase();
  if (!code) return null;
  return `https://svgs.scryfall.io/sets/${code}.svg`;
}

export function scryfallPrimaryFace(card: ScryfallCard): ScryfallCard | ScryfallCardFace {
  return card.card_faces?.[0] ?? card;
}

export function scryfallFinishAvailability(finishes: string[] | undefined): {
  canAddNonfoil: boolean;
  canAddFoil: boolean;
  canAddEtched: boolean;
} {
  if (!finishes || finishes.length === 0) {
    return { canAddNonfoil: true, canAddFoil: true, canAddEtched: true };
  }
  return {
    canAddNonfoil: finishes.includes('nonfoil'),
    canAddFoil: finishes.includes('foil'),
    canAddEtched: finishes.includes('etched'),
  };
}
