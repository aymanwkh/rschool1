import { useEffect, useState, type FormEvent } from 'react';
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Modal,
  Paper,
  ScrollArea,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { useDisclosure } from '@mantine/hooks';
import { Form, useActionData, useFetcher, useLoaderData, useNavigation } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconCalendar, IconEdit, IconPlus, IconSearch, IconTrash } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireUserId } from '~/session.server';
import { notify } from '~/utils/notify';
import { confirmAction } from '~/utils/confirm';

interface StudyYear {
  id: number;
  year_no: number;
  name: string;
  first_semester_date: string;
  second_semester_date: string;
}

interface StudyYearValues {
  year_no: number;
  name: string;
  first_semester_date: string;
  second_semester_date: string;
}

const PAGE_SIZE = 6;

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function loadStudyYearsPage({
  page: requestedPage,
  query,
}: {
  page: number;
  query: string;
}) {
  const trimmedQuery = query.trim();
  let filtered = db.selectFrom('study_years');
  if (trimmedQuery) {
    const pattern = `%${trimmedQuery}%`;
    const yearNumber = Number(trimmedQuery);
    filtered = filtered.where((eb) => {
      const conditions = [eb('name', 'like', pattern)];
      if (Number.isSafeInteger(yearNumber)) {
        conditions.push(eb('year_no', '=', yearNumber));
      }
      return eb.or(conditions);
    });
  }

  const countRow = await filtered
    .select((eb) => eb.fn.countAll<number>().as('count'))
    .executeTakeFirstOrThrow();
  const total = Number(countRow.count);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Number.isInteger(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, totalPages)
    : 1;
  const studyYears = await filtered
    .select(['id', 'year_no', 'name', 'first_semester_date', 'second_semester_date'])
    .orderBy('year_no', 'desc')
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .execute();

  return { studyYears, page, totalPages, total, query: trimmedQuery };
}

type StudyYearsPageData = Awaited<ReturnType<typeof loadStudyYearsPage>>;

function readStudyYearValues(formData: FormData) {
  const yearNoText = String(formData.get('year_no') || '').trim();
  const name = String(formData.get('name') || '').trim();
  const firstSemesterDate = String(formData.get('first_semester_date') || '').trim();
  const secondSemesterDate = String(formData.get('second_semester_date') || '').trim();
  const yearNo = Number(yearNoText);

  if (!yearNoText || !name || !firstSemesterDate || !secondSemesterDate) {
    return { error: 'studyYears.errors.required' as const };
  }
  if (!/^\d+$/.test(yearNoText) || !Number.isSafeInteger(yearNo) || yearNo <= 0) {
    return { error: 'studyYears.errors.invalidYear' as const };
  }
  if (!isValidDate(firstSemesterDate) || !isValidDate(secondSemesterDate)) {
    return { error: 'studyYears.errors.required' as const };
  }
  return {
    values: {
      year_no: yearNo,
      name,
      first_semester_date: firstSemesterDate,
      second_semester_date: secondSemesterDate,
    } satisfies StudyYearValues,
  };
}

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);
  return loadStudyYearsPage({ page: 1, query: '' });
}

export async function action({ request }: ActionFunctionArgs) {
  await requireUserId(request);
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'load-more') {
    const page = Number(formData.get('page'));
    const query = String(formData.get('q') || '');
    return {
      kind: 'more' as const,
      ...(await loadStudyYearsPage({ page, query })),
    };
  }

  if (intent === 'search') {
    const query = formData.get('clear') === '1' ? '' : String(formData.get('q') || '');
    return {
      kind: 'search' as const,
      ...(await loadStudyYearsPage({ page: 1, query })),
    };
  }

  if (intent === 'create' || intent === 'update') {
    const result = readStudyYearValues(formData);
    if ('error' in result) {
      return result;
    }

    const id = intent === 'update' ? Number(formData.get('id')) : undefined;
    if (id !== undefined && (!Number.isInteger(id) || id <= 0)) {
      return { error: 'studyYears.errors.invalidId' };
    }

    let duplicateQuery = db
      .selectFrom('study_years')
      .select('id')
      .where('year_no', '=', result.values.year_no);
    if (id !== undefined) {
      duplicateQuery = duplicateQuery.where('id', '!=', id);
    }
    if (await duplicateQuery.executeTakeFirst()) {
      return { error: 'studyYears.errors.duplicateYear' };
    }

    if (intent === 'create') {
      await db.insertInto('study_years').values(result.values).execute();
      return { success: true as const, intent };
    }

    const updateResult = await db
      .updateTable('study_years')
      .set(result.values)
      .where('id', '=', id!)
      .executeTakeFirst();
    if (updateResult.numUpdatedRows === 0n) {
      return { error: 'studyYears.errors.invalidId' };
    }
    return { success: true as const, intent };
  }

  if (intent === 'delete') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'studyYears.errors.invalidId' };
    }
    await db.deleteFrom('study_years').where('id', '=', id).execute();
    return { success: true as const, intent: 'delete' as const };
  }

  return { error: 'studyYears.errors.unknownIntent' };
}

export default function StudyYearsPage() {
  const { t } = useTranslation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const deleteFetcher = useFetcher<typeof action>();
  const loadMoreFetcher = useFetcher<typeof action>();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedStudyYear, setSelectedStudyYear] = useState<StudyYear | null>(null);
  const [yearNo, setYearNo] = useState('');
  const [name, setName] = useState('');
  const [firstSemesterDate, setFirstSemesterDate] = useState<string | null>(null);
  const [secondSemesterDate, setSecondSemesterDate] = useState<string | null>(null);
  const isSaving = navigation.state === 'submitting';

  const searchData =
    actionData && 'kind' in actionData && actionData.kind === 'search' ? actionData : null;
  const baseData: StudyYearsPageData = searchData ?? loaderData;

  const [paginationState, setPaginationState] = useState<{
    base: StudyYearsPageData;
    extraStudyYears: StudyYear[];
    loadedPage: number;
  }>(() => ({ base: baseData, extraStudyYears: [], loadedPage: baseData.page }));

  const currentPagination =
    paginationState.base === baseData
      ? paginationState
      : { base: baseData, extraStudyYears: [], loadedPage: baseData.page };
  const { extraStudyYears, loadedPage } = currentPagination;

  useEffect(() => {
    setPaginationState({ base: baseData, extraStudyYears: [], loadedPage: baseData.page });
  }, [baseData]);

  useEffect(() => {
    const data = loadMoreFetcher.data;
    if (!data || !('kind' in data) || data.kind !== 'more') {
      return;
    }

    setPaginationState((previous) => {
      if (
        previous.base !== baseData ||
        data.query !== baseData.query ||
        data.page <= previous.loadedPage
      ) {
        return previous;
      }
      return {
        base: baseData,
        extraStudyYears: [...previous.extraStudyYears, ...data.studyYears],
        loadedPage: data.page,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadMoreFetcher.data]);

  useEffect(() => {
    if (actionData && 'success' in actionData && actionData.success) {
      closeModal();
      notify.success(
        t(actionData.intent === 'create' ? 'studyYears.notify.create' : 'studyYears.notify.update'),
      );
    }
  }, [actionData, closeModal]);

  useEffect(() => {
    if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData]);

  useEffect(() => {
    const data = deleteFetcher.data;
    if (!data || !('success' in data) || !data.success || data.intent !== 'delete') {
      return;
    }
    notify.success(t('studyYears.notify.delete'));
  }, [deleteFetcher.data]);

  function startCreate() {
    setModalMode('create');
    setSelectedStudyYear(null);
    setYearNo('');
    setName('');
    setFirstSemesterDate(null);
    setSecondSemesterDate(null);
    openModal();
  }

  function startEdit(studyYear: StudyYear) {
    setModalMode('edit');
    setSelectedStudyYear(studyYear);
    setYearNo(String(studyYear.year_no));
    setName(studyYear.name);
    setFirstSemesterDate(studyYear.first_semester_date);
    setSecondSemesterDate(studyYear.second_semester_date);
    openModal();
  }

  async function startDelete(studyYear: StudyYear) {
    if (await confirmAction(t('studyYears.confirm.title'), t('studyYears.confirm.message'))) {
      deleteFetcher.submit(
        { intent: 'delete', id: String(studyYear.id) },
        { method: 'post' },
      );
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (
      !/^\d+$/.test(yearNo.trim()) ||
      !Number.isSafeInteger(Number(yearNo)) ||
      Number(yearNo) <= 0 ||
      !name.trim() ||
      !firstSemesterDate ||
      !isValidDate(firstSemesterDate) ||
      !secondSemesterDate ||
      !isValidDate(secondSemesterDate)
    ) {
      event.preventDefault();
    }
  }

  const studyYears = [...baseData.studyYears, ...extraStudyYears];
  const hasMore = loadedPage < baseData.totalPages;

  function handleLoadMore() {
    loadMoreFetcher.submit(
      { intent: 'load-more', page: String(loadedPage + 1), q: baseData.query },
      { method: 'post', defaultShouldRevalidate: false },
    );
  }

  return (
    <Stack gap="lg" py="sm">
      <Group justify="space-between" align="flex-end" wrap="wrap" gap="md">
        <Box>
          <Text size="sm" c="dimmed" mb={4}>{t('studyYears.title')}</Text>
        </Box>
        <Button leftSection={<IconPlus size={17} />} onClick={startCreate}>
          {t('studyYears.add')}
        </Button>
      </Group>

      <Paper withBorder radius="sm" p={0}>
        <Box p="md" style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
          <Form method="post" role="search" defaultShouldRevalidate={false}>
            <input type="hidden" name="intent" value="search" />
            <Group gap="sm" align="flex-end">
              <TextInput
                key={baseData.query}
                name="q"
                placeholder={t('studyYears.searchPlaceholder')}
                defaultValue={baseData.query}
                leftSection={<IconSearch size={16} />}
                style={{ flex: 1 }}
              />
              <Button type="submit" variant="light">{t('studyYears.search')}</Button>
              {baseData.query && (
                <Button type="submit" name="clear" value="1" variant="subtle" color="gray">
                  {t('studyYears.clear')}
                </Button>
              )}
            </Group>
          </Form>
        </Box>
        <ScrollArea>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('studyYears.columnNumber')}</Table.Th>
                <Table.Th>{t('studyYears.columnName')}</Table.Th>
                <Table.Th>{t('studyYears.columnFirstSemester')}</Table.Th>
                <Table.Th>{t('studyYears.columnSecondSemester')}</Table.Th>
                <Table.Th w={100}>{t('studyYears.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {studyYears.map((studyYear) => (
                <Table.Tr key={studyYear.id}>
                  <Table.Td>{studyYear.year_no}</Table.Td>
                  <Table.Td>{studyYear.name}</Table.Td>
                  <Table.Td>{studyYear.first_semester_date}</Table.Td>
                  <Table.Td>{studyYear.second_semester_date}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('studyYears.edit')}>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          aria-label={t('studyYears.edit')}
                          onClick={() => startEdit(studyYear)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('studyYears.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('studyYears.delete')}
                          onClick={() => startDelete(studyYear)}
                          loading={
                            deleteFetcher.state !== 'idle' &&
                            deleteFetcher.formData?.get('id') === String(studyYear.id)
                          }
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {studyYears.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={5}>
                    <Text ta="center" c="dimmed" py="xl">{t('studyYears.empty')}</Text>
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
            {t('studyYears.viewingCount', { count: studyYears.length, total: baseData.total })}
          </Text>
          {hasMore && (
            <Button
              variant="subtle"
              size="xs"
              onClick={handleLoadMore}
              loading={loadMoreFetcher.state !== 'idle'}
            >
              {t('studyYears.loadMore')}
            </Button>
          )}
        </Group>
      </Paper>

      <Modal
        opened={modalOpened}
        onClose={closeModal}
        title={modalMode === 'edit' ? t('studyYears.editTitle') : t('studyYears.add')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleSubmit}>
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={modalMode === 'edit' ? 'update' : 'create'}
            />
            {modalMode === 'edit' && selectedStudyYear && (
              <input type="hidden" name="id" value={selectedStudyYear.id} />
            )}
            <TextInput
              label={t('studyYears.numberLabel')}
              name="year_no"
              type="number"
              min={1}
              value={yearNo}
              onChange={(event) => setYearNo(event.currentTarget.value)}
              required
              autoFocus
            />
            <TextInput
              label={t('studyYears.nameLabel')}
              name="name"
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              required
            />
            <DateInput
              label={t('studyYears.firstSemesterDateLabel')}
              name="first_semester_date"
              valueFormat="YYYY-MM-DD"
              value={firstSemesterDate}
              onChange={setFirstSemesterDate}
              required
            />
            <DateInput
              label={t('studyYears.secondSemesterDateLabel')}
              name="second_semester_date"
              valueFormat="YYYY-MM-DD"
              value={secondSemesterDate}
              onChange={setSecondSemesterDate}
              required
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {modalMode === 'edit' ? t('studyYears.saveEdit') : t('studyYears.saveCreate')}
              </Button>
              <Button variant="default" onClick={closeModal} type="button">
                {t('studyYears.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Stack>
  );
}
