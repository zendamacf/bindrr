import { NextResponse } from 'next/server';
import { type ImportFormat, isImportFormat } from '@/lib/collection/csv/formats';

/** Reads the `format` query parameter of an export. The default is the bindrr format. */
export function parseExportFormat(
  searchParams: URLSearchParams,
): { format: ImportFormat } | { response: NextResponse } {
  const format = searchParams.get('format') ?? 'bindrr';
  if (!isImportFormat(format)) {
    return { response: NextResponse.json({ error: 'Unknown format' }, { status: 400 }) };
  }
  return { format };
}
