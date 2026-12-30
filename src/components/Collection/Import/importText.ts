import type { ImportProgressUpdate } from '@/lib/collection/csv/client';
import type { ImportLineSource } from '@/lib/collection/csv/parseImportRows';

/** What a line of the file says, in one sentence. */
export function fileValues(source: ImportLineSource): string {
  return [
    source.name,
    source.set && `set ${source.set}`,
    source.collectorNumber && `number ${source.collectorNumber}`,
    source.finish,
    source.language,
    source.quantity && `quantity ${source.quantity}`,
  ]
    .filter(Boolean)
    .join(', ');
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;
}

export function progressLabel({ stage, done, total }: ImportProgressUpdate): string {
  switch (stage) {
    case 'parse':
      return 'Reading the file…';
    case 'lookup':
    case 'scryfall':
      return `Looking up cards… ${done} of ${total}`;
    case 'search':
      return `Searching by card name… ${done} of ${total}`;
    case 'collection':
      return 'Checking your collection…';
    case 'commit':
      return `Adding cards… ${done} of ${total}`;
  }
}
