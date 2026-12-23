import { describe, expect, it } from 'vitest';
import { parseListFilters } from './listFilters';

describe('parseListFilters', () => {
  it('reads the filter parameters', () => {
    expect(
      parseListFilters(
        new URLSearchParams({ filter_search: 'bolt', filter_set: '3', filter_rarity: 'R' }),
      ),
    ).toEqual({ filterSearch: 'bolt', filterSet: 3, filterRarity: 'R' });
  });

  it('ignores empty and bad values', () => {
    expect(parseListFilters(new URLSearchParams({ filter_search: '', filter_set: 'abc' }))).toEqual(
      { filterSearch: undefined, filterSet: undefined, filterRarity: undefined },
    );
  });
});
