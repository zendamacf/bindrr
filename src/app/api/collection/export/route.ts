import { NextResponse } from 'next/server';
import { csvExportResponse } from '@/lib/api/csvExportResponse';
import { parseListFilters } from '@/lib/api/listFilters';
import { rateLimitForRequest } from '@/lib/api/rateLimitSession';
import { listCollectionForExport } from '@/lib/collection/listCollectionForExport';

export async function GET(request: Request) {
  const { user, blocked } = await rateLimitForRequest(request);
  if (blocked) return blocked;
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const filters = parseListFilters(new URL(request.url).searchParams);
  return csvExportResponse({
    kind: 'collection',
    userId: user.id,
    batches: listCollectionForExport(user.id, filters),
  });
}
