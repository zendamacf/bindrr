'use client';

import { ActionIcon, Menu, Tooltip } from '@mantine/core';
import { DownloadSimpleIcon } from '@phosphor-icons/react/DownloadSimple';
import { FunnelSimpleIcon } from '@phosphor-icons/react/FunnelSimple';
import { StackIcon } from '@phosphor-icons/react/Stack';
import { exportApiUrl } from '@/routes';

type ExportCsvMenuProps = {
  path: Parameters<typeof exportApiUrl>[0];
  /** Query parameters of the active filters. Empty values are ignored. */
  filters: Record<string, string | null | undefined>;
  umamiEvent: string;
  testId: string;
};

export function ExportCsvMenu({ path, filters, umamiEvent, testId }: ExportCsvMenuProps) {
  const hasFilters = Object.values(filters).some(Boolean);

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
        <Menu.Label>Download as CSV</Menu.Label>
        <Menu.Item
          component="a"
          href={hasFilters ? exportApiUrl(path, filters) : undefined}
          download
          // Disabled rather than hidden, so the menu keeps the same shape.
          disabled={!hasFilters}
          leftSection={<FunnelSimpleIcon size={16} />}
          data-testid={`${testId}-filtered`}
          data-umami-event={umamiEvent}
          data-umami-event-scope="filtered"
        >
          Cards that match the filters
        </Menu.Item>
        <Menu.Item
          component="a"
          href={path}
          download
          leftSection={<StackIcon size={16} />}
          data-testid={`${testId}-all`}
          data-umami-event={umamiEvent}
          data-umami-event-scope="all"
        >
          All cards
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
