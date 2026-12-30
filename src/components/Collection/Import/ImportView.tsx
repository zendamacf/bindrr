'use client';

import {
  Alert,
  Anchor,
  Button,
  Checkbox,
  FileInput,
  Group,
  List,
  Modal,
  Progress,
  SegmentedControl,
  Select,
  Stack,
  Text,
  Textarea,
  Title,
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { trackUmamiEvent } from '@/lib/analytics/trackUmamiEvent';
import { umamiEvents } from '@/lib/analytics/umamiEvents';
import {
  commitCollectionImport,
  type ImportProgressUpdate,
  NothingImportedError,
  previewCollectionImport,
} from '@/lib/collection/csv/client';
import { FORMATS, IMPORT_FORMATS, isImportFormat } from '@/lib/collection/csv/formats';
import {
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  type ImportRowError,
} from '@/lib/collection/csv/parseImportRows';
import type { ImportPreviewResult, ImportSummaryResult } from '@/lib/collection/csv/types';
import { collectionKeys } from '@/lib/collection/query-keys';
import { wishlistKeys } from '@/lib/wishlist/query-keys';
import { routes } from '@/routes';
import { CardPicker, type PickedCard } from './CardPicker';
import classes from './Import.module.css';
import { plural, progressLabel } from './importText';
import { ProblemLines } from './ProblemLines';
import { ReadyTable } from './ReadyTable';

type Step = 'input' | 'working' | 'review' | 'done';
type Tab = 'problems' | 'ready';

const AUTO_FORMAT = 'auto';

const FORMAT_OPTIONS = [
  { value: AUTO_FORMAT, label: 'Detect from the file' },
  ...IMPORT_FORMATS.map((value) => ({ value, label: FORMATS[value].label })),
];

export function ImportView() {
  const qc = useQueryClient();
  const isMobile = useMediaQuery('(max-width: 48.75rem)', false);
  const [step, setStep] = useState<Step>('input');
  const [csv, setCsv] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<string>(AUTO_FORMAT);
  const [progress, setProgress] = useState<ImportProgressUpdate | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [summary, setSummary] = useState<ImportSummaryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fixes, setFixes] = useState<ReadonlyMap<number, PickedCard>>(new Map());
  const [picking, setPicking] = useState<ImportRowError | null>(null);
  const [tab, setTab] = useState<Tab>('problems');
  const [committing, setCommitting] = useState(false);
  /** An import stopped, and the server may have saved some or all cards. */
  const [interrupted, setInterrupted] = useState(false);
  const [checked, setChecked] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const committingRef = useRef(false);

  // A preview has no use after the user leaves. An import that started must finish.
  useEffect(
    () => () => {
      if (!committingRef.current) abortRef.current?.abort();
    },
    [],
  );

  // A reload or a closed tab loses the fixes, so the browser asks first.
  const hasUnsavedWork = committing || (step === 'review' && fixes.size > 0);
  useEffect(() => {
    if (!hasUnsavedWork) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedWork]);

  const reset = () => {
    setStep('input');
    setCsv('');
    setFile(null);
    setFormat(AUTO_FORMAT);
    setProgress(null);
    setPreview(null);
    setSummary(null);
    setError(null);
    setFixes(new Map());
    setInterrupted(false);
    setChecked(false);
    setConfirmingDiscard(false);
  };

  const run = async <T,>(work: (signal: AbortSignal) => Promise<T>): Promise<T | null> => {
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setProgress({ stage: 'parse', done: 0, total: 1 });
    setStep('working');
    try {
      return await work(controller.signal);
    } catch (e) {
      if (controller.signal.aborted) return null;
      // A lost connection is a `TypeError` with a message from the browser, such as "Failed to fetch".
      const lost = e instanceof TypeError;
      const message = e instanceof Error ? e.message : 'The import failed. Try again.';
      setError(lost ? 'The connection to the server was lost.' : message);
      return null;
    }
  };

  const requestedFormat = isImportFormat(format) ? format : undefined;

  const startPreview = async () => {
    const result = await run((signal) =>
      previewCollectionImport(csv, setProgress, signal, requestedFormat),
    );
    if (abortRef.current?.signal.aborted) return;
    if (!result || result.fatal) {
      if (result?.fatal) setError(result.fatal);
      setStep('input');
      return;
    }
    setPreview(result);
    setFixes(new Map());
    setTab(result.errors.some((e) => !e.excluded) ? 'problems' : 'ready');
    setStep('review');
  };

  const startImport = async () => {
    committingRef.current = true;
    setCommitting(true);
    const corrections = [...fixes.values()].map(({ card: _card, ...correction }) => correction);
    setInterrupted(false);
    setChecked(false);
    const result = await run(async (signal) => {
      try {
        return await commitCollectionImport(csv, setProgress, signal, requestedFormat, corrections);
      } catch (e) {
        if (!(e instanceof NothingImportedError)) {
          setInterrupted(true);
          void qc.invalidateQueries({ queryKey: collectionKeys.all });
          void qc.invalidateQueries({ queryKey: wishlistKeys.all });
        }
        throw e;
      }
    });
    committingRef.current = false;
    setCommitting(false);
    if (!result) {
      setStep('review');
      return;
    }
    setSummary(result);
    setStep('done');
    trackUmamiEvent(umamiEvents.collectionImport, {
      added: result.added,
      updated: result.updated,
    });
    void qc.invalidateQueries({ queryKey: collectionKeys.all });
    // Imported copies change the owned counts on the wishlist.
    void qc.invalidateQueries({ queryKey: wishlistKeys.all });
  };

  const onFile = async (selected: File | null) => {
    setError(null);
    if (!selected) {
      setFile(null);
      setCsv('');
      return;
    }
    if (selected.size > IMPORT_MAX_BYTES) {
      setFile(null);
      setCsv('');
      setError('The file is too large. The limit is 5 MB. Divide it into smaller files.');
      return;
    }
    setFile(selected);
    setCsv(await selected.text());
  };

  const problems = preview?.errors.filter((e) => !e.excluded) ?? [];
  const excluded = preview?.errors.filter((e) => e.excluded) ?? [];
  const copiesReady =
    (preview?.entries.reduce((sum, entry) => sum + entry.quantityToAdd, 0) ?? 0) +
    [...fixes.values()].reduce((sum, fix) => sum + fix.quantity, 0);
  const linesLeftOut = (preview?.errors.length ?? 0) - fixes.size;
  const determinate = progress && progress.stage !== 'parse' && progress.stage !== 'collection';

  return (
    <Stack gap="md" data-testid="import-csv-page">
      <Title order={2} fz={28} mt="xs">
        Import cards
      </Title>

      {error && (
        <Alert color="red" data-testid="import-csv-error">
          {error}
        </Alert>
      )}

      {step === 'input' && (
        <div className={classes.start}>
          <Stack gap="sm">
            <FileInput
              label="CSV file"
              placeholder="Choose a file"
              accept=".csv,text/csv"
              clearable
              value={file}
              onChange={onFile}
            />
            {file ? (
              <Text size="sm" c="dimmed">
                Using {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB). Clear the file
                to paste CSV text.
              </Text>
            ) : (
              <Textarea
                label="Or paste CSV"
                placeholder={'set,collector_number,quantity,finish\nlea,232,1,nonfoil'}
                autosize
                minRows={6}
                maxRows={14}
                value={csv}
                onChange={(event) => setCsv(event.currentTarget.value)}
              />
            )}
            <Select
              label="Format"
              data={FORMAT_OPTIONS}
              value={format}
              onChange={(value) => setFormat(value ?? AUTO_FORMAT)}
              allowDeselect={false}
              data-testid="import-csv-format"
            />
            <Group>
              <Button onClick={startPreview} disabled={csv.trim() === ''}>
                Check the file
              </Button>
            </Group>
          </Stack>

          <Stack gap="xs" className={classes.panel}>
            <Title order={3} fz="lg">
              What you can import
            </Title>
            <List size="sm" spacing={4}>
              <List.Item>A collection export from ManaBox, Moxfield or Archidekt</List.Item>
              <List.Item>An inventory export from Deckbox</List.Item>
              <List.Item>
                Your own file with the columns set, collector_number and quantity
              </List.Item>
            </List>
            <Text size="sm" c="dimmed">
              Up to {IMPORT_MAX_ROWS.toLocaleString('en-US')} lines and 5 MB for each file. Nothing
              is added until you have checked the result.
            </Text>
          </Stack>
        </div>
      )}

      {step === 'working' && progress && (
        <Stack gap="xs" maw={560} data-testid="import-csv-progress">
          <Text aria-live="polite">{progressLabel(progress)}</Text>
          <Progress
            value={determinate && progress.total > 0 ? (progress.done / progress.total) * 100 : 100}
            animated={!determinate}
            striped={!determinate}
            aria-label={progressLabel(progress)}
          />
          <Text size="sm" c="dimmed">
            {committing
              ? 'Your cards are being saved. Stay on this page to see the result.'
              : 'A large file can take a few minutes. Stay on this page.'}
          </Text>
          {!committing && (
            <Group>
              <Button
                variant="default"
                onClick={() => {
                  abortRef.current?.abort();
                  setStep('input');
                }}
              >
                Cancel
              </Button>
            </Group>
          )}
        </Stack>
      )}

      {step === 'review' && preview && (
        <>
          <Text>
            Read as a {FORMATS[preview.format].label} file.{' '}
            {problems.length > 0
              ? 'Fix the lines that need it, or leave them out. '
              : excluded.length === 0 && 'Every line is ready. '}
            Importing adds to the quantities you own now.
          </Text>

          {interrupted && (
            <Alert color="orange" title="Check your collection before you try again">
              <Stack gap="xs">
                <Text size="sm">
                  The import stopped before it finished. Some or all cards may be saved. Importing
                  again adds those cards a second time.{' '}
                  <Anchor href={routes.collectionActivity} target="_blank" size="sm">
                    See your recent activity
                  </Anchor>
                </Text>
                <Checkbox
                  label="I checked my collection and want to import again"
                  checked={checked}
                  onChange={(event) => setChecked(event.currentTarget.checked)}
                />
              </Stack>
            </Alert>
          )}

          {excluded.length > 0 && (
            <Text size="sm" c="dimmed">
              Proxy cards are not imported. Left out: {excluded.length === 1 ? 'line' : 'lines'}{' '}
              {excluded.map((e) => e.line).join(', ')}.
            </Text>
          )}

          {problems.length > 0 && (
            <SegmentedControl
              value={tab}
              onChange={(value) => setTab(value as Tab)}
              data={[
                { value: 'problems', label: `Needs a fix (${problems.length - fixes.size})` },
                { value: 'ready', label: `Ready (${preview.entries.length})` },
              ]}
              style={{ alignSelf: 'flex-start' }}
            />
          )}

          {/* Hidden, not removed, so each list keeps its page when the user changes tab. */}
          <div hidden={tab !== 'problems' || problems.length === 0}>
            <ProblemLines
              problems={problems}
              fixes={fixes}
              onFind={setPicking}
              onUndo={(line) =>
                setFixes((old) => {
                  const next = new Map(old);
                  next.delete(line);
                  return next;
                })
              }
            />
          </div>
          <div hidden={tab !== 'ready' && problems.length > 0}>
            <ReadyTable entries={preview.entries} fixes={fixes} />
          </div>

          <div className={classes.bar}>
            <Button
              variant="default"
              onClick={() => (fixes.size > 0 ? setConfirmingDiscard(true) : reset())}
            >
              Choose another file
            </Button>
            <Group gap="sm">
              {linesLeftOut > 0 && (
                <Text size="sm" c="dimmed">
                  {plural(linesLeftOut, 'line')} will be left out
                </Text>
              )}
              <Button
                onClick={startImport}
                disabled={copiesReady === 0 || (interrupted && !checked)}
              >
                Import {plural(copiesReady, 'card')}
              </Button>
            </Group>
          </div>

          <Modal
            opened={confirmingDiscard}
            onClose={() => setConfirmingDiscard(false)}
            title={`Discard ${plural(fixes.size, 'fix', 'fixes')}?`}
            centered
          >
            <Stack gap="md">
              <Text size="sm">The cards you picked are lost if you choose another file.</Text>
              <Group justify="flex-end">
                <Button variant="default" onClick={() => setConfirmingDiscard(false)}>
                  Keep my fixes
                </Button>
                <Button color="red" onClick={reset}>
                  Discard
                </Button>
              </Group>
            </Stack>
          </Modal>

          <CardPicker
            problem={picking}
            format={preview.format}
            isMobile={isMobile}
            onClose={() => setPicking(null)}
            onPick={(picked) => {
              setFixes((old) => new Map(old).set(picked.line, picked));
              setPicking(null);
            }}
          />
        </>
      )}

      {step === 'done' && summary && (
        <Stack gap="sm" maw={720}>
          <Text fz="lg" data-testid="import-csv-summary">
            Imported {plural(summary.copiesAdded, 'card')}. {summary.added} new to your collection,{' '}
            {summary.updated} you already owned.
          </Text>
          {summary.errors.length > 0 && (
            <Alert
              color="yellow"
              title={`${plural(summary.errors.length, 'line')} not imported`}
              data-testid="import-csv-row-errors"
            >
              <List size="sm" spacing={2}>
                {summary.errors.map((e) => (
                  <List.Item key={`${e.line}:${e.reason}`}>
                    Line {e.line}: {e.reason}
                  </List.Item>
                ))}
              </List>
              <Text size="sm" mt="xs">
                To add these, import a file with only these lines. Importing the whole file again
                adds the other cards a second time.
              </Text>
            </Alert>
          )}
          <Group>
            <Button component={Link} href={routes.collection}>
              View collection
            </Button>
            <Anchor component="button" type="button" onClick={reset}>
              Import another file
            </Anchor>
          </Group>
        </Stack>
      )}
    </Stack>
  );
}
