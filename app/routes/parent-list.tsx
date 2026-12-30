import { useEffect, useState } from 'react';
import { Badge, Box, Button, Group, Paper, ScrollArea, Stack, Table, Text, TextInput } from '@mantine/core';
import { Form, Link, useFetcher, useLoaderData } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireRole } from '~/session.server';

interface ParentListItem {
  id: number;
  name: string;
  nationality: string;
  national_id: string;
  mobile_no: string;
  status: string;
}

const PAGE_SIZE = 6;

async function loadParentsPage({ page: requestedPage, query }: { page: number; query: string }) {
  const trimmedQuery = query.trim();
  let filtered = db
    .selectFrom('parents as p')
    .innerJoin('countries as c', 'c.id', 'p.nationality');
  if (trimmedQuery) {
    const pattern = `%${trimmedQuery}%`;
    filtered = filtered.where((eb) =>
      eb.or([
        eb('p.name', 'like', pattern),
        eb('p.national_id', 'like', pattern),
        eb('p.mobile_no', 'like', pattern),
        eb('c.name', 'like', pattern),
      ]),
    );
  }

  const countRow = await filtered
    .select((eb) => eb.fn.countAll<number>().as('count'))
    .executeTakeFirstOrThrow();
  const total = Number(countRow.count);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Number.isInteger(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, totalPages)
    : 1;
  const parents = await filtered
    .select([
      'p.id',
      'p.name',
      'c.name as nationality',
      'p.national_id',
      'p.mobile_no',
      'p.status',
    ])
    .orderBy('p.id', 'asc')
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .execute();

  return { parents, page, totalPages, total, query: trimmedQuery };
}

type ParentsPageData = Awaited<ReturnType<typeof loadParentsPage>>;

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireRole(request, ['system_admin', 'editor', 'viewer']);
  const url = new URL(request.url);
  return {
    ...(await loadParentsPage({ page: 1, query: url.searchParams.get('q') ?? '' })),
    canCreate: user.role !== 'viewer',
  };
}

export async function action({ request }: ActionFunctionArgs) {
  await requireRole(request, ['system_admin', 'editor', 'viewer']);
  const formData = await request.formData();
  if (formData.get('intent') !== 'load-more') {
    return { error: 'parents.errors.unknownIntent' };
  }

  const page = Number(formData.get('page'));
  const query = String(formData.get('q') || '');
  return {
    kind: 'more' as const,
    ...(await loadParentsPage({ page, query })),
  };
}

export default function ParentsPage() {
  const { t } = useTranslation();
  const loaderData = useLoaderData<typeof loader>();
  const loadMoreFetcher = useFetcher<typeof action>();
  const [paginationState, setPaginationState] = useState<{
    base: ParentsPageData;
    extraParents: ParentListItem[];
    loadedPage: number;
  }>(() => ({ base: loaderData, extraParents: [], loadedPage: loaderData.page }));

  const currentPagination =
    paginationState.base === loaderData
      ? paginationState
      : { base: loaderData, extraParents: [], loadedPage: loaderData.page };
  const { extraParents, loadedPage } = currentPagination;

  useEffect(() => {
    setPaginationState({ base: loaderData, extraParents: [], loadedPage: loaderData.page });
  }, [loaderData]);

  useEffect(() => {
    const data = loadMoreFetcher.data;
    if (!data || !('kind' in data) || data.kind !== 'more') return;

    setPaginationState((previous) => {
      if (
        previous.base !== loaderData ||
        data.query !== loaderData.query ||
        data.page <= previous.loadedPage
      ) {
        return previous;
      }
      return {
        base: loaderData,
        extraParents: [...previous.extraParents, ...data.parents],
        loadedPage: data.page,
      };
    });
  }, [loadMoreFetcher.data, loaderData]);

  const parents = [...loaderData.parents, ...extraParents];
  const hasMore = loadedPage < loaderData.totalPages;

  function handleLoadMore() {
    loadMoreFetcher.submit(
      { intent: 'load-more', page: String(loadedPage + 1), q: loaderData.query },
      { method: 'post', defaultShouldRevalidate: false },
    );
  }

  return (
    <Stack gap="lg" py="sm">
      <Group justify="space-between" align="flex-end" wrap="wrap" gap="md">
        <Text size="sm" c="dimmed">{t('parents.title')}</Text>
        {loaderData.canCreate && (
          <Button component={Link} to="/dashboard/parents/new" leftSection={<IconPlus size={17} />}>
            {t('parents.add')}
          </Button>
        )}
      </Group>

      <Paper withBorder radius="sm" p={0}>
        <Box p="md" style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
          <Form method="get" role="search">
            <Group gap="sm" align="flex-end">
              <TextInput
                key={loaderData.query}
                name="q"
                placeholder={t('parents.searchPlaceholder')}
                defaultValue={loaderData.query}
                leftSection={<IconSearch size={16} />}
                style={{ flex: 1 }}
              />
              <Button type="submit" variant="light">{t('parents.search')}</Button>
              {loaderData.query && (
                <Button component={Link} to="/dashboard/parents" variant="subtle" color="gray">
                  {t('parents.clear')}
                </Button>
              )}
            </Group>
          </Form>
        </Box>
        <ScrollArea>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('parents.columnName')}</Table.Th>
                <Table.Th>{t('parents.columnNationality')}</Table.Th>
                <Table.Th>{t('parents.columnNationalId')}</Table.Th>
                <Table.Th>{t('parents.columnMobile')}</Table.Th>
                <Table.Th>{t('parents.columnStatus')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {parents.map((parent) => (
                <Table.Tr key={parent.id}>
                  <Table.Td>
                    <Link to={`/dashboard/parents/${parent.id}`}>{parent.name}</Link>
                  </Table.Td>
                  <Table.Td>{parent.nationality}</Table.Td>
                  <Table.Td>{parent.national_id}</Table.Td>
                  <Table.Td>{parent.mobile_no}</Table.Td>
                  <Table.Td>
                    <Badge>{t(`parents.status.${parent.status}`)}</Badge>
                  </Table.Td>
                </Table.Tr>
              ))}
              {parents.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={6}>
                    <Text ta="center" c="dimmed" py="xl">{t('parents.empty')}</Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </ScrollArea>
        <Group
          justify="space-between"
          px="md"
          py="sm"
          style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}
        >
          <Text size="xs" c="dimmed">
            {t('parents.viewingCount', { count: parents.length, total: loaderData.total })}
          </Text>
          {hasMore && (
            <Button
              variant="subtle"
              size="xs"
              onClick={handleLoadMore}
              loading={loadMoreFetcher.state !== 'idle'}
            >
              {t('parents.loadMore')}
            </Button>
          )}
        </Group>
      </Paper>
    </Stack>
  );
}
