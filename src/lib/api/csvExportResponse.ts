import { logApiError } from '@/lib/api/errors';
import { type ExportKind, type ExportRow, exportFilename } from '@/lib/collection/csv/exportFormat';
import { EXPORT_WRITERS } from '@/lib/collection/csv/exportWriters';
import type { ImportFormat } from '@/lib/collection/csv/formats';
import { csvLine } from '@/lib/collection/csv/serializeCsv';

// Excel reads a CSV without a byte order mark as a legacy code page and breaks non-ASCII names.
const UTF8_BOM = String.fromCharCode(0xfeff);

/**
 * Streams the export so a large collection is never built in memory. The status is sent
 * before the rows are read, so a failure cannot become a 500: the stream errors instead,
 * and the browser reports the download as failed rather than saving a cut-off file.
 */
export function csvExportResponse(params: {
  kind: ExportKind;
  userId: number;
  batches: AsyncIterable<ExportRow[]>;
  format?: ImportFormat;
}): Response {
  const format = params.format ?? 'bindrr';
  const writer = EXPORT_WRITERS[format];
  const encoder = new TextEncoder();
  const iterator = params.batches[Symbol.asyncIterator]();
  let headerSent = false;

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!headerSent) {
        headerSent = true;
        const mark = writer.byteOrderMark ? UTF8_BOM : '';
        controller.enqueue(encoder.encode(mark + csvLine(writer.columns)));
        return;
      }
      try {
        const { done, value } = await iterator.next();
        if (done) {
          controller.close();
          return;
        }
        controller.enqueue(
          encoder.encode(value.map((row) => csvLine(writer.fields(row))).join('')),
        );
      } catch (error) {
        logApiError(error, {
          route: `/api/${params.kind}/export`,
          method: 'GET',
          userId: params.userId,
        });
        controller.error(error);
      }
    },
    async cancel() {
      await iterator.return?.();
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${exportFilename(params.kind, new Date(), format)}"`,
      'cache-control': 'no-store',
    },
  });
}
