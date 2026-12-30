'use client';

import {
  Button,
  Group,
  Modal,
  NumberInput,
  Pagination,
  Stack,
  Table,
  Text,
  TextInput,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { MagnifyingGlassIcon } from '@phosphor-icons/react/MagnifyingGlass';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { searchCards } from '@/lib/collection/api';
import type { ImportCorrection } from '@/lib/collection/csv/corrections';
import { FORMATS, type ImportFormat } from '@/lib/collection/csv/formats';
import { IMPORT_MAX_QUANTITY, type ImportRowError } from '@/lib/collection/csv/parseImportRows';
import { finishLabelForFinish, finishMantineColor } from '@/lib/collection/finish';
import { pageCount, paginateSlice } from '@/lib/collection/helpers';
import type { CardSearchResult } from '@/lib/collection/types';
import { DEFAULT_SCRYFALL_LANGUAGE, scryfallLanguageLabel } from '@/lib/scryfall/languages';
import { fileValues } from './importText';

const MIN_QUERY_LENGTH = 3;
const PAGE_SIZE = 8;

export type PickedCard = ImportCorrection & { card: CardSearchResult };

type CardPickerProps = {
  /** The line to fix. The dialog is closed without one. */
  problem: ImportRowError | null;
  format: ImportFormat;
  onPick: (picked: PickedCard) => void;
  onClose: () => void;
  isMobile: boolean;
};

export function CardPicker({ problem, format, onPick, onClose, isMobile }: CardPickerProps) {
  return (
    <Modal
      opened={problem != null}
      onClose={onClose}
      title={problem ? `Find the card for line ${problem.line}` : ''}
      size="xl"
      fullScreen={isMobile}
    >
      {problem && (
        <PickerBody key={problem.line} problem={problem} format={format} onPick={onPick} />
      )}
    </Modal>
  );
}

function PickerBody({
  problem,
  format,
  onPick,
}: Pick<CardPickerProps, 'format' | 'onPick'> & { problem: ImportRowError }) {
  const source = problem.source;
  const fileQuantity = Number(source?.quantity);
  const [quantity, setQuantity] = useState<number | string>(
    Number.isInteger(fileQuantity) && fileQuantity >= 1 ? fileQuantity : 1,
  );
  const [search, setSearch] = useState(source?.name ?? '');
  const [query] = useDebouncedValue(search.trim(), 300);
  const [page, setPage] = useState(1);
  const language =
    (source?.language && FORMATS[format].toLanguageCode(source.language)) ||
    DEFAULT_SCRYFALL_LANGUAGE;

  const results = useQuery({
    queryKey: ['importCardSearch', query, language],
    queryFn: () => searchCards(query, language),
    enabled: query.length >= MIN_QUERY_LENGTH,
  });
  const cards = results.data ?? [];
  const validQuantity =
    typeof quantity === 'number' && quantity >= 1 && quantity <= IMPORT_MAX_QUANTITY;

  return (
    <Stack gap="sm">
      {source && <Text size="sm">In your file: {fileValues(source)}</Text>}
      <Group align="flex-end" wrap="wrap">
        <TextInput
          label="Card name"
          description={`Add set:neo to show one set. Language: ${scryfallLanguageLabel(language)}.`}
          leftSection={<MagnifyingGlassIcon size={16} />}
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            setPage(1);
          }}
          style={{ flex: 1, minWidth: '14rem' }}
          data-autofocus
        />
        <NumberInput
          label="Quantity"
          value={quantity}
          onChange={setQuantity}
          min={1}
          max={IMPORT_MAX_QUANTITY}
          allowDecimal={false}
          w={110}
        />
      </Group>

      {query.length < MIN_QUERY_LENGTH ? (
        <Text c="dimmed" size="sm">
          Type at least {MIN_QUERY_LENGTH} characters to search.
        </Text>
      ) : results.isPending ? (
        <Text c="dimmed" size="sm">
          Searching…
        </Text>
      ) : results.isError ? (
        <Text c="red" size="sm" role="alert">
          The search failed. Change the name to try again.
        </Text>
      ) : cards.length === 0 ? (
        <Text c="dimmed" size="sm">
          No cards found. Check the spelling of the name.
        </Text>
      ) : (
        <>
          <Table verticalSpacing="xs">
            <Table.Tbody>
              {paginateSlice(cards, page, PAGE_SIZE).map((card) => (
                <Table.Tr key={card.scryfallId}>
                  <Table.Td w={64}>
                    {card.imageUrl && (
                      // biome-ignore lint/performance/noImgElement: Scryfall already serves sized images
                      <img src={card.imageUrl} alt="" width={48} loading="lazy" />
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={600}>
                      {card.name}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {card.setName} ({card.setCode}) #{card.collectorNumber}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Group gap="xs" justify="flex-end">
                      {(
                        [
                          ['nonfoil', card.canAddNonfoil],
                          ['foil', card.canAddFoil],
                          ['etched', card.canAddEtched],
                        ] as const
                      ).map(
                        ([finish, available]) =>
                          available && (
                            <Button
                              key={finish}
                              size="xs"
                              variant={finish === 'nonfoil' ? 'default' : 'light'}
                              color={finishMantineColor(finish)}
                              disabled={!validQuantity}
                              aria-label={`Use ${finishLabelForFinish(finish)} ${card.name} from ${card.setName}, number ${card.collectorNumber}`}
                              onClick={() =>
                                onPick({
                                  line: problem.line,
                                  scryfallId: card.scryfallId,
                                  finish,
                                  quantity: quantity as number,
                                  card,
                                })
                              }
                            >
                              {finishLabelForFinish(finish)}
                            </Button>
                          ),
                      )}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          {cards.length > PAGE_SIZE && (
            <Group justify="center">
              <Pagination
                size="sm"
                total={pageCount(cards.length, PAGE_SIZE)}
                value={page}
                onChange={setPage}
              />
            </Group>
          )}
        </>
      )}
    </Stack>
  );
}
