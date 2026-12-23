import { NextResponse } from 'next/server';
import { csvExportResponse } from '@/lib/api/csvExportResponse';
import { parseListFilters } from '@/lib/api/listFilters';
import { rateLimitForRequest } from '@/lib/api/rateLimitSession';
import { isWishlistFinish } from '@/lib/wishlist/finish';
import { listWishlistForExport } from '@/lib/wishlist/listWishlistForExport';

export async function GET(request: Request) {
  const { user, blocked } = await rateLimitForRequest(request);
  if (blocked) return blocked;
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const finish = searchParams.get('filter_finish');
  return csvExportResponse({
    kind: 'wishlist',
    userId: user.id,
    batches: listWishlistForExport(user.id, {
      ...parseListFilters(searchParams),
      filterFinish: isWishlistFinish(finish) ? finish : undefined,
    }),
  });
}
