/**
 * Canonical application paths. Import from here instead of string literals.
 *
 * Auth: public vs session-protected paths are defined in `src/lib/auth/routePolicy.ts`
 * and enforced in `src/middleware.ts`.
 */
export const routes = {
  home: '/',
  login: '/login',
  logout: '/logout',
  collection: '/collection',
  collectionActivity: '/collection/activity',
  collectionImport: '/collection/import',
  analytics: '/analytics',
  wishlist: '/wishlist',
  /** Sentry tunnel (see next.config.ts). */
  monitoring: '/monitoring',
} as const;

export const apiRoutes = {
  collection: '/api/collection',
  collectionAnalytics: '/api/collection/analytics',
  collectionSets: '/api/collection/sets',
  collectionItem: (id: number | string) => `/api/collection/${id}`,
  collectionItemScryfall: (id: number | string) => `/api/collection/${id}/scryfall`,
  collectionItemPriceHistory: (id: number | string) => `/api/collection/${id}/price-history`,
  cardSearch: '/api/cards/search',
  userPreferences: '/api/user/preferences',
  collectionAdd: '/api/collection/add',
  collectionImport: '/api/collection/import',
  collectionImportPreview: '/api/collection/import/preview',
  collectionActivity: '/api/collection/activity',
  collectionExport: '/api/collection/export',
  wishlist: '/api/wishlist',
  wishlistAdd: '/api/wishlist/add',
  wishlistExport: '/api/wishlist/export',
  wishlistAny: '/api/wishlist/any',
  wishlistAnyItem: (id: number | string) => `/api/wishlist/any/${id}`,
  wishlistAnyPrintings: (id: number | string) => `/api/wishlist/any/${id}/printings`,
  wishlistItem: (id: number | string) => `/api/wishlist/${id}`,
  wishlistItemMove: (id: number | string) => `/api/wishlist/${id}/move`,
  cronUpdateRates: '/api/cron/update-rates',
  cronSyncPrices: '/api/cron/sync-prices',
} as const;

export const routeMap = {
  pages: routes,
  api: apiRoutes,
} as const;

export type PageRoute = (typeof routes)[keyof typeof routes];
export type ApiRoute = (typeof apiRoutes)[keyof typeof apiRoutes];

export function collectionApiUrl(searchParams?: URLSearchParams): string {
  const base = apiRoutes.collection;
  if (!searchParams || searchParams.size === 0) return base;
  return `${base}?${searchParams.toString()}`;
}

export function exportApiUrl(
  path: typeof apiRoutes.collectionExport | typeof apiRoutes.wishlistExport,
  filters: Record<string, string | null | undefined> = {},
): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) searchParams.set(key, value);
  }
  return searchParams.size === 0 ? path : `${path}?${searchParams.toString()}`;
}
