import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRoutes, exportApiUrl } from '@/routes';

const getSession = vi.fn();
const listCollectionForExport = vi.fn();

vi.mock('@/utils/auth/session', () => ({ getSession }));
vi.mock('@/lib/collection/listCollectionForExport', () => ({ listCollectionForExport }));

async function* noRows() {}

describe('GET /api/collection/export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when not authenticated', async () => {
    getSession.mockResolvedValue(null);

    const { GET } = await import('./route');
    const response = await GET(new Request(`http://localhost${apiRoutes.collectionExport}`));

    expect(response.status).toBe(401);
    expect(listCollectionForExport).not.toHaveBeenCalled();
  });

  it('exports the rows of the user that match the filters', async () => {
    getSession.mockResolvedValue({ id: 5, email: 'a@b.com' });
    listCollectionForExport.mockReturnValue(noRows());

    const { GET } = await import('./route');
    const response = await GET(
      new Request(
        `http://localhost${exportApiUrl(apiRoutes.collectionExport, {
          filter_search: 'bolt',
          filter_set: '7',
          filter_rarity: 'R',
        })}`,
      ),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toMatch(/bindrr-collection-/);
    expect(listCollectionForExport).toHaveBeenCalledWith(5, {
      filterSearch: 'bolt',
      filterSet: 7,
      filterRarity: 'R',
    });
  });
});
