import { NextResponse } from 'next/server';
import { csvExportResponse } from '@/lib/api/csvExportResponse';
import { parseExportFormat } from '@/lib/api/exportFormatParam';
import { parseListFilters } from '@/lib/api/listFilters';
import { rateLimitForRequest } from '@/lib/api/rateLimitSession';
import { listCollectionForExport } from '@/lib/collection/listCollectionForExport';

export async function GET(request: Request) {
  const { user, blocked } = await rateLimitForRequest(request);
  if (blocked) return blocked;
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const requested = parseExportFormat(searchParams);
  if ('response' in requested) return requested.response;

  const filters = parseListFilters(searchParams);
  return csvExportResponse({
    format: requested.format,
    kind: 'collection',
    userId: user.id,
    batches: listCollectionForExport(user.id, filters),
  });
}
