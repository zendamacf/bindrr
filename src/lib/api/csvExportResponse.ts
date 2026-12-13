import { logApiError } from '@/lib/api/errors';
import {
  EXPORT_COLUMNS,
  type ExportKind,
  type ExportRow,
  exportFilename,
  exportRowFields,
} from '@/lib/collection/csv/exportFormat';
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
}): Response {
  const encoder = new TextEncoder();
  const iterator = params.batches[Symbol.asyncIterator]();
  let headerSent = false;

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!headerSent) {
        headerSent = true;
        controller.enqueue(encoder.encode(UTF8_BOM + csvLine(EXPORT_COLUMNS)));
        return;
      }
      try {
        const { done, value } = await iterator.next();
        if (done) {
          controller.close();
          return;
        }
        controller.enqueue(
          encoder.encode(value.map((row) => csvLine(exportRowFields(row))).join('')),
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
      'content-disposition': `attachment; filename="${exportFilename(params.kind)}"`,
      'cache-control': 'no-store',
    },
  });
}
