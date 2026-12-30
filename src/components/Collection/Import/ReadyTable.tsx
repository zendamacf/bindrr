'use client';

import { Pagination, Stack, Table, Text, TextInput } from '@mantine/core';
import { MagnifyingGlassIcon } from '@phosphor-icons/react/MagnifyingGlass';
import { useState } from 'react';
import type { ImportPreviewEntry } from '@/lib/collection/csv/types';
import { finishLabelForFinish } from '@/lib/collection/finish';
import { clampPage, pageCount, paginateSlice } from '@/lib/collection/helpers';
import { scryfallLanguageLabel } from '@/lib/scryfall/languages';
import listing from '../Listing.module.css';
import type { PickedCard } from './CardPicker';
import { plural } from './importText';

const PAGE_SIZE = 50;

type ReadyTableProps = {
  entries: ImportPreviewEntry[];
  /** Lines that the user fixed. A fix can add to a card in this table. */
  fixes: ReadonlyMap<number, PickedCard>;
};

export function ReadyTable({ entries, fixes }: ReadyTableProps) {
  const fixed = new Map<string, number>();
  for (const fix of fixes.values()) {
    const key = `${fix.scryfallId}:${fix.finish}`;
    fixed.set(key, (fixed.get(key) ?? 0) + fix.quantity);
  }
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const term = filter.trim().toLowerCase();
  const matches = term
    ? entries.filter((entry) => entry.name.toLowerCase().includes(term))
    : entries;
  const pages = pageCount(matches.length, PAGE_SIZE);
  const current = clampPage(page, pages);

  return (
    <Stack gap="sm">
      <TextInput
        aria-label="Filter by card name"
        placeholder="Filter by card name"
        leftSection={<MagnifyingGlassIcon size={16} />}
        value={filter}
        onChange={(event) => {
          setFilter(event.currentTarget.value);
          setPage(1);
        }}
        maw={320}
      />
      {matches.length === 0 ? (
        <Text c="dimmed">No cards to show.</Text>
      ) : (
        <Table.ScrollContainer minWidth={480}>
          <Table className={listing.table} highlightOnHover data-testid="import-csv-preview">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Card</Table.Th>
                <Table.Th>Set</Table.Th>
                <Table.Th>Language</Table.Th>
                <Table.Th>Finish</Table.Th>
                <Table.Th ta="right">You own</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {paginateSlice(matches, current, PAGE_SIZE).map((entry) => (
                <Table.Tr key={entry.lines[0]}>
                  <Table.Td>{entry.name}</Table.Td>
                  <Table.Td>
                    {entry.setCode} #{entry.collectorNumber}
                  </Table.Td>
                  <Table.Td>{scryfallLanguageLabel(entry.language)}</Table.Td>
                  <Table.Td>{finishLabelForFinish(entry.finish)}</Table.Td>
                  <Table.Td ta="right" className="numeric">
                    {entry.currentQuantity > 0 ? entry.currentQuantity : 'New'} →{' '}
                    {entry.newQuantity + (fixed.get(`${entry.scryfallId}:${entry.finish}`) ?? 0)}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {pages > 1 && <Pagination total={pages} value={current} onChange={setPage} />}
      {matches.length > 0 && (
        <Text size="sm" c="dimmed">
          {plural(matches.length, 'row')}
        </Text>
      )}
    </Stack>
  );
}
