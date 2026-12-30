'use client';

import { Button, Group, Pagination, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import type { ImportRowError } from '@/lib/collection/csv/parseImportRows';
import { finishLabelForFinish } from '@/lib/collection/finish';
import { clampPage, pageCount, paginateSlice } from '@/lib/collection/helpers';
import type { PickedCard } from './CardPicker';
import classes from './Import.module.css';
import { fileValues, plural } from './importText';

const PAGE_SIZE = 20;

type ProblemLinesProps = {
  problems: ImportRowError[];
  fixes: ReadonlyMap<number, PickedCard>;
  onFind: (problem: ImportRowError) => void;
  onUndo: (line: number) => void;
};

export function ProblemLines({ problems, fixes, onFind, onUndo }: ProblemLinesProps) {
  const [page, setPage] = useState(1);
  const pages = pageCount(problems.length, PAGE_SIZE);
  const current = clampPage(page, pages);

  return (
    <Stack gap="sm">
      <ul className={classes.problems} data-testid="import-problems">
        {paginateSlice(problems, current, PAGE_SIZE).map((problem) => {
          const fix = fixes.get(problem.line);
          return (
            <li key={problem.line} className={`${classes.panel} ${classes.problem}`}>
              <div className={`${classes.pocket} ${fix ? classes.filled : ''}`}>
                {fix?.card.imageUrl ? (
                  // biome-ignore lint/performance/noImgElement: Scryfall already serves sized images
                  <img src={fix.card.imageUrl} alt="" />
                ) : (
                  <span aria-hidden>{fix ? '✓' : '?'}</span>
                )}
              </div>
              <Stack gap={4}>
                <Text fw={600}>
                  {fix
                    ? `Line ${problem.line}: ${fix.card.name}`
                    : `Line ${problem.line}: ${problem.reason}`}
                </Text>
                {fix && (
                  <Text size="sm">
                    {fix.card.setName} #{fix.card.collectorNumber},{' '}
                    {finishLabelForFinish(fix.finish)}, {plural(fix.quantity, 'card')}
                  </Text>
                )}
                {problem.source && (
                  <Text size="sm" c="dimmed" className={classes.fileValues}>
                    In your file: {fileValues(problem.source)}
                  </Text>
                )}
              </Stack>
              <Group gap="xs" className={classes.actions}>
                <Button
                  variant={fix ? 'default' : 'filled'}
                  size="sm"
                  onClick={() => onFind(problem)}
                  aria-label={`${fix ? 'Change the card' : 'Find the card'} for line ${problem.line}`}
                >
                  {fix ? 'Change' : 'Find the card'}
                </Button>
                {fix && (
                  <Button variant="subtle" size="sm" onClick={() => onUndo(problem.line)}>
                    Undo
                  </Button>
                )}
              </Group>
            </li>
          );
        })}
      </ul>
      {pages > 1 && <Pagination total={pages} value={current} onChange={setPage} />}
    </Stack>
  );
}
