'use client';

import { ActionIcon, Menu, NativeSelect, Tooltip } from '@mantine/core';
import { DownloadSimpleIcon } from '@phosphor-icons/react/DownloadSimple';
import { FunnelSimpleIcon } from '@phosphor-icons/react/FunnelSimple';
import { StackIcon } from '@phosphor-icons/react/Stack';
import { useState } from 'react';
import { FORMATS, IMPORT_FORMATS, type ImportFormat } from '@/lib/collection/csv/formats';
import { exportApiUrl } from '@/routes';

const FORMAT_OPTIONS = IMPORT_FORMATS.map((value) => ({ value, label: FORMATS[value].label }));

type ExportCsvMenuProps = {
  path: Parameters<typeof exportApiUrl>[0];
  /** Query parameters of the active filters. Empty values are ignored. */
  filters: Record<string, string | null | undefined>;
  umamiEvent: string;
  testId: string;
};

export function ExportCsvMenu({ path, filters, umamiEvent, testId }: ExportCsvMenuProps) {
  const hasFilters = Object.values(filters).some(Boolean);
  const [format, setFormat] = useState<ImportFormat>('bindrr');
  // The server uses the bindrr format without the parameter.
  const formatParam = format === 'bindrr' ? null : format;

  return (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <Tooltip label="Export CSV" withArrow>
          <ActionIcon
            variant="default"
            size="input-sm"
            aria-label="Export CSV"
            data-testid={testId}
          >
            <DownloadSimpleIcon size={18} />
          </ActionIcon>
        </Tooltip>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Format</Menu.Label>
        <NativeSelect
          aria-label="Export format"
          data={FORMAT_OPTIONS}
          value={format}
          onChange={(event) => setFormat(event.currentTarget.value as ImportFormat)}
          // The menu moves the focus on the arrow keys. Here they change the format.
          onKeyDown={(event) => {
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') event.stopPropagation();
          }}
          px="xs"
          pb="xs"
          data-testid={`${testId}-format`}
        />
        <Menu.Label>Download as CSV</Menu.Label>
        <Menu.Item
          component="a"
          href={hasFilters ? exportApiUrl(path, { ...filters, format: formatParam }) : undefined}
          download
          // Disabled rather than hidden, so the menu keeps the same shape.
          disabled={!hasFilters}
          leftSection={<FunnelSimpleIcon size={16} />}
          data-testid={`${testId}-filtered`}
          data-umami-event={umamiEvent}
          data-umami-event-scope="filtered"
          data-umami-event-format={format}
        >
          Cards that match the filters
        </Menu.Item>
        <Menu.Item
          component="a"
          href={exportApiUrl(path, { format: formatParam })}
          download
          leftSection={<StackIcon size={16} />}
          data-testid={`${testId}-all`}
          data-umami-event={umamiEvent}
          data-umami-event-scope="all"
          data-umami-event-format={format}
        >
          All cards
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
