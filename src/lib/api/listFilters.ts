import type { ExportFilters } from '@/lib/collection/csv/exportFormat';

export function parseSetId(value: string | null): number | undefined {
  if (!value) return undefined;
  const id = Number.parseInt(value, 10);
  return Number.isFinite(id) ? id : undefined;
}

export function parseListFilters(searchParams: URLSearchParams): ExportFilters {
  return {
    filterSearch: searchParams.get('filter_search') || undefined,
    filterSet: parseSetId(searchParams.get('filter_set')),
    filterRarity: searchParams.get('filter_rarity') || undefined,
  };
}
