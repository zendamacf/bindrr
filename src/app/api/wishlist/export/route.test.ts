import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRoutes, exportApiUrl } from '@/routes';

const getSession = vi.fn();
const listWishlistForExport = vi.fn();

vi.mock('@/utils/auth/session', () => ({ getSession }));
vi.mock('@/lib/wishlist/listWishlistForExport', () => ({ listWishlistForExport }));

async function* noRows() {}

function request(filters: Record<string, string> = {}) {
  return new Request(`http://localhost${exportApiUrl(apiRoutes.wishlistExport, filters)}`);
}

describe('GET /api/wishlist/export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listWishlistForExport.mockReturnValue(noRows());
  });

  it('returns 401 when not authenticated', async () => {
    getSession.mockResolvedValue(null);

    const { GET } = await import('./route');
    const response = await GET(request());

    expect(response.status).toBe(401);
    expect(listWishlistForExport).not.toHaveBeenCalled();
  });

  it('exports the rows of the user that match the filters', async () => {
    getSession.mockResolvedValue({ id: 9, email: 'a@b.com' });

    const { GET } = await import('./route');
    const response = await GET(request({ filter_search: 'bolt', filter_finish: 'foil' }));

    expect(response.headers.get('content-disposition')).toMatch(/bindrr-wishlist-/);
    expect(listWishlistForExport).toHaveBeenCalledWith(9, {
      filterSearch: 'bolt',
      filterSet: undefined,
      filterRarity: undefined,
      filterFinish: 'foil',
    });
  });

  it('uses the requested format and rejects an unknown one', async () => {
    getSession.mockResolvedValue({ id: 9, email: 'a@b.com' });
    const { GET } = await import('./route');

    const known = await GET(request({ format: 'deckbox' }));
    expect(known.headers.get('content-disposition')).toMatch(/bindrr-wishlist-deckbox-/);
    expect((await GET(request({ format: 'nope' }))).status).toBe(400);
  });

  it('ignores a finish filter that is not valid', async () => {
    getSession.mockResolvedValue({ id: 9, email: 'a@b.com' });

    const { GET } = await import('./route');
    await GET(request({ filter_finish: 'shiny' }));

    expect(listWishlistForExport).toHaveBeenCalledWith(
      9,
      expect.objectContaining({ filterFinish: undefined }),
    );
  });
});
