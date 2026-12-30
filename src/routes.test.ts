import { describe, expect, it } from 'vitest';
import { apiRoutes, collectionApiUrl, exportApiUrl, routeMap, routes } from './routes';

describe('routes', () => {
  it('exposes a map of page and API paths', () => {
    expect(routeMap.pages).toEqual({
      home: '/',
      login: '/login',
      logout: '/logout',
      collection: '/collection',
      collectionActivity: '/collection/activity',
      collectionImport: '/collection/import',
      monitoring: '/monitoring',
      analytics: '/analytics',
      wishlist: '/wishlist',
    });
    expect(routeMap.api).toMatchObject({
      cardSearch: '/api/cards/search',
      collection: '/api/collection',
      collectionAnalytics: '/api/collection/analytics',
      collectionAdd: '/api/collection/add',
      collectionActivity: '/api/collection/activity',
      collectionSets: '/api/collection/sets',
      collectionExport: '/api/collection/export',
      wishlist: '/api/wishlist',
      wishlistAdd: '/api/wishlist/add',
      wishlistExport: '/api/wishlist/export',
      cronUpdateRates: '/api/cron/update-rates',
      cronSyncPrices: '/api/cron/sync-prices',
    });
    expect(apiRoutes.collectionItem(42)).toBe('/api/collection/42');
    expect(apiRoutes.wishlistItem(42)).toBe('/api/wishlist/42');
    expect(apiRoutes.wishlistItemMove(42)).toBe('/api/wishlist/42/move');
    expect(apiRoutes.collectionItemScryfall(42)).toBe('/api/collection/42/scryfall');
  });

  it('uses unique path values within each group', () => {
    expect(new Set(Object.values(routes)).size).toBe(Object.keys(routes).length);
    const apiPathValues = Object.values(apiRoutes).filter((v) => typeof v === 'string');
    expect(new Set(apiPathValues).size).toBe(apiPathValues.length);
  });

  it('builds collection API URLs with query strings', () => {
    const params = new URLSearchParams({ page: '2', sort: 'name' });
    expect(collectionApiUrl(params)).toBe('/api/collection?page=2&sort=name');
    expect(collectionApiUrl()).toBe('/api/collection');
  });

  it('builds CSV export URLs and leaves out empty filters', () => {
    expect(exportApiUrl(apiRoutes.collectionExport)).toBe('/api/collection/export');
    expect(
      exportApiUrl(apiRoutes.wishlistExport, {
        filter_search: 'bolt',
        filter_set: null,
        filter_rarity: undefined,
        filter_finish: '',
      }),
    ).toBe('/api/wishlist/export?filter_search=bolt');
  });
});
