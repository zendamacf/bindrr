import { describe, expect, it } from 'vitest';
import { applyCorrections, isCorrectionList } from './corrections';
import { parseImportRows } from './parseImportRows';

const fix = {
  line: 3,
  scryfallId: '0000579f-7b35-4ed3-b44c-db2a538066fe',
  finish: 'foil' as const,
  quantity: 4,
};

describe('isCorrectionList', () => {
  it('accepts valid corrections', () => {
    expect(isCorrectionList([])).toBe(true);
    expect(isCorrectionList([fix, { ...fix, line: 4 }])).toBe(true);
  });

  it.each([
    ['not a list', fix],
    ['a bad card ID', [{ ...fix, scryfallId: 'x' }]],
    ['a bad finish', [{ ...fix, finish: 'any' }]],
    ['a quantity of 0', [{ ...fix, quantity: 0 }]],
    ['a line that is not a number', [{ ...fix, line: '3' }]],
    ['two answers for one line', [fix, fix]],
    ['an empty item', [null]],
  ])('rejects %s', (_name, value) => {
    expect(isCorrectionList(value)).toBe(false);
  });
});

describe('applyCorrections', () => {
  const parsed = parseImportRows(
    'name,set,collector_number,quantity\nSol Ring,lea,232,1\nBolt,lea,161,zero',
  );

  it('keeps the values of the file for each line', () => {
    expect(parsed.sources.get(3)).toMatchObject({ name: 'Bolt', quantity: 'zero' });
  });

  it('replaces a line with a problem by the chosen printing', () => {
    const { rows, errors } = applyCorrections(parsed, [fix]);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ line: 3, scryfallId: fix.scryfallId, quantity: 4 });
  });

  it('replaces a line that the file could read', () => {
    const { rows } = applyCorrections(parsed, [{ ...fix, line: 2 }]);
    expect(rows).toEqual([expect.objectContaining({ line: 2, scryfallId: fix.scryfallId })]);
  });

  it('does not let a correction bring back a proxy', () => {
    const proxies = parseImportRows(
      'Count,Name,Edition,Collector Number,Proxy\n1,Sol Ring,c21,263,True',
    );
    const { rows, errors } = applyCorrections(proxies, [{ ...fix, line: 2 }]);
    expect(rows).toEqual([]);
    expect(errors).toEqual([expect.objectContaining({ line: 2, excluded: true })]);
  });

  it('ignores a line that is not in the file', () => {
    const { rows, errors } = applyCorrections(parsed, [{ ...fix, line: 99 }]);
    expect(rows).toHaveLength(1);
    expect(errors).toHaveLength(1);
  });
});
