import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExportRow } from '@/lib/collection/csv/exportFormat';
import { csvExportResponse } from './csvExportResponse';

const { logApiError } = vi.hoisted(() => ({ logApiError: vi.fn() }));
vi.mock('@/lib/api/errors', () => ({ logApiError }));

const row: ExportRow = {
  name: 'Borborygmos, Enraged',
  setCode: 'DGM',
  setName: "Dragon's Maze",
  collectorNumber: '58',
  quantity: 2,
  language: 'en',
  finish: 'foil',
  scryfallId: 'id-1',
};

async function* batches(...items: ExportRow[][]) {
  yield* items;
}

describe('csvExportResponse', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('streams a BOM, the header and each batch as a download', async () => {
    const response = csvExportResponse({
      kind: 'collection',
      userId: 1,
      batches: batches([row], [row]),
    });

    expect(response.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(response.headers.get('content-disposition')).toMatch(
      /^attachment; filename="bindrr-collection-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const line = '"Borborygmos, Enraged",dgm,58,2,en,foil,id-1\r\n';
    expect(new TextDecoder().decode(bytes.slice(3))).toBe(
      `name,set,collector_number,quantity,language,finish,scryfall_id\r\n${line}${line}`,
    );
  });

  it('writes the format of another app without a byte order mark', async () => {
    const response = csvExportResponse({
      kind: 'collection',
      userId: 1,
      batches: batches([row]),
      format: 'moxfield',
    });

    expect(response.headers.get('content-disposition')).toMatch(/bindrr-collection-moxfield-/);
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('Count');
  });

  it('logs the error and fails the stream when reading rows fails', async () => {
    async function* failing(): AsyncGenerator<ExportRow[]> {
      yield [row];
      throw new Error('db down');
    }

    const response = csvExportResponse({ kind: 'wishlist', userId: 9, batches: failing() });

    await expect(response.text()).rejects.toThrow('db down');
    expect(logApiError).toHaveBeenCalledWith(expect.any(Error), {
      route: '/api/wishlist/export',
      method: 'GET',
      userId: 9,
    });
  });

  it('stops reading rows when the client cancels the download', async () => {
    const finished = vi.fn();
    async function* rows(): AsyncGenerator<ExportRow[]> {
      try {
        yield [row];
        yield [row];
      } finally {
        finished();
      }
    }

    const reader = csvExportResponse({
      kind: 'collection',
      userId: 1,
      batches: rows(),
    }).body?.getReader();
    await reader?.read();
    await reader?.read();
    await reader?.cancel();

    expect(finished).toHaveBeenCalled();
  });
});
