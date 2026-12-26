import { useEffect, useState, type FormEvent } from 'react';
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Modal,
  Paper,
  ScrollArea,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { Form, useActionData, useFetcher, useLoaderData, useNavigation } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconEdit, IconPlus, IconSearch, IconTrash } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireUserId } from '~/session.server';
import { notify } from '~/utils/notify';
import { confirmAction } from '~/utils/confirm';

type ClassStage = 'primary' | 'secondary';

interface ClassItem {
  id: number;
  name: string;
  stage: ClassStage;
}

const PAGE_SIZE = 6;
const STAGES: ClassStage[] = ['primary', 'secondary'];

function isStage(value: string): value is ClassStage {
  return STAGES.includes(value as ClassStage);
}

async function loadClassesPage({ page: requestedPage, query }: { page: number; query: string }) {
  const trimmedQuery = query.trim();
  let filtered = db.selectFrom('classes');
  if (trimmedQuery) {
    filtered = filtered.where('name', 'like', `%${trimmedQuery}%`);
  }

  const countRow = await filtered
    .select((eb) => eb.fn.countAll<number>().as('count'))
    .executeTakeFirstOrThrow();
  const total = Number(countRow.count);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Number.isInteger(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, totalPages)
    : 1;
  const rows = await filtered
    .select(['id', 'name', 'stage'])
    .orderBy('id', 'asc')
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .execute();

  const classes: ClassItem[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    stage: isStage(r.stage) ? r.stage : 'primary',
  }));

  return { classes, page, totalPages, total, query: trimmedQuery };
}

type ClassesPageData = Awaited<ReturnType<typeof loadClassesPage>>;

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);
  return loadClassesPage({ page: 1, query: '' });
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
      ...(await loadClassesPage({ page, query })),
    };
  }

  if (intent === 'search') {
    const query = formData.get('clear') === '1' ? '' : String(formData.get('q') || '');
    return {
      kind: 'search' as const,
      ...(await loadClassesPage({ page: 1, query })),
    };
  }

  if (intent === 'create') {
    const name = String(formData.get('name') || '').trim();
    const stageValue = String(formData.get('stage') || '').trim();
    if (!name || !isStage(stageValue)) {
      return { error: 'classes.errors.required' };
    }
    await db.insertInto('classes').values({ name, stage: stageValue }).execute();
    return { success: true as const, intent: 'create' as const };
  }

  if (intent === 'update') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'classes.errors.invalidId' };
    }
    const name = String(formData.get('name') || '').trim();
    const stageValue = String(formData.get('stage') || '').trim();
    if (!name || !isStage(stageValue)) {
      return { error: 'classes.errors.required' };
    }
    await db.updateTable('classes').set({ name, stage: stageValue }).where('id', '=', id).execute();
    return { success: true as const, intent: 'update' as const };
  }

  if (intent === 'delete') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'classes.errors.invalidId' };
    }
    await db.deleteFrom('classes').where('id', '=', id).execute();
    return { success: true as const, intent: 'delete' as const };
  }

  return { error: 'classes.errors.unknownIntent' };
}

export default function ClassesPage() {
  const { t } = useTranslation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const deleteFetcher = useFetcher();
  const loadMoreFetcher = useFetcher<typeof action>();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedClass, setSelectedClass] = useState<ClassItem | null>(null);
  const [name, setName] = useState('');
  const [stage, setStage] = useState<ClassStage>('primary');
  const isSaving = navigation.state === 'submitting';

  const stageOptions = [
    { value: 'primary', label: t('classes.stage.primary') },
    { value: 'secondary', label: t('classes.stage.secondary') },
  ];

  const searchData =
    actionData && 'kind' in actionData && actionData.kind === 'search' ? actionData : null;
  const baseData: ClassesPageData = searchData ?? loaderData;

  const [paginationState, setPaginationState] = useState<{
    base: ClassesPageData;
    extraClasses: ClassItem[];
    loadedPage: number;
  }>(() => ({ base: baseData, extraClasses: [], loadedPage: baseData.page }));

  const currentPagination =
    paginationState.base === baseData
      ? paginationState
      : { base: baseData, extraClasses: [], loadedPage: baseData.page };
  const { extraClasses, loadedPage } = currentPagination;

  useEffect(() => {
    setPaginationState({ base: baseData, extraClasses: [], loadedPage: baseData.page });
  }, [baseData]);

  useEffect(() => {
    const data = loadMoreFetcher.data;
    if (!data || !('kind' in data) || data.kind !== 'more') {
      return;
    }

    setPaginationState((prev) => {
      if (prev.base !== baseData || data.query !== baseData.query || data.page <= prev.loadedPage) {
        return prev;
      }
      return {
        base: baseData,
        extraClasses: [...prev.extraClasses, ...data.classes],
        loadedPage: data.page,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadMoreFetcher.data]);

  useEffect(() => {
    if (actionData && 'success' in actionData && actionData.success) {
      closeModal();
      const message =
        actionData.intent === 'create' ? t('classes.notify.create') : t('classes.notify.update');
      notify.success(message);
    }
  }, [actionData, closeModal]);

  useEffect(() => {
    if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData]);

  useEffect(() => {
    const data = deleteFetcher.data;
    if (!data || !('success' in data) || !data.success) {
      return;
    }
    notify.success(t('classes.notify.delete'));
  }, [deleteFetcher.data]);

  function startCreate() {
    setModalMode('create');
    setSelectedClass(null);
    setName('');
    setStage('primary');
    openModal();
  }

  function startEdit(item: ClassItem) {
    setModalMode('edit');
    setSelectedClass(item);
    setName(item.name);
    setStage(item.stage);
    openModal();
  }

  async function startDelete(item: ClassItem) {
    if (await confirmAction(t('classes.confirm.title'), t('classes.confirm.message'))) {
      deleteFetcher.submit({ intent: 'delete', id: String(item.id) }, { method: 'post' });
    }
  }

  function handleClose() {
    closeModal();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (!name.trim() || !isStage(stage)) {
      event.preventDefault();
    }
  }

  const classes = [...baseData.classes, ...extraClasses];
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
          <Text size="sm" c="dimmed" mb={4}>{t('classes.title')}</Text>
        </Box>
        <Button leftSection={<IconPlus size={17} />} onClick={startCreate}>
          {t('classes.addClass')}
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
                label={t('classes.searchLabel')}
                placeholder={t('classes.searchPlaceholder')}
                defaultValue={baseData.query}
                leftSection={<IconSearch size={16} />}
                style={{ flex: 1 }}
              />
              <Button type="submit" variant="light">{t('classes.search')}</Button>
              {baseData.query && (
                <Button type="submit" name="clear" value="1" variant="subtle" color="gray">
                  {t('classes.clear')}
                </Button>
              )}
            </Group>
          </Form>
        </Box>
        <ScrollArea>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('classes.columnName')}</Table.Th>
                <Table.Th>{t('classes.columnStage')}</Table.Th>
                <Table.Th w={100}>{t('classes.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {classes.map((item) => (
                <Table.Tr key={item.id}>
                  <Table.Td>{item.name}</Table.Td>
                  <Table.Td>{t(`classes.stage.${item.stage}`)}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('classes.edit')}>
                        <ActionIcon variant="subtle" color="blue" aria-label={t('classes.edit')} onClick={() => startEdit(item)}>
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('classes.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('classes.delete')}
                          onClick={() => startDelete(item)}
                          loading={deleteFetcher.state !== 'idle' && deleteFetcher.formData?.get('id') === String(item.id)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {classes.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={3}>
                    <Text ta="center" c="dimmed" py="xl">{t('classes.empty')}</Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </ScrollArea>
        <Group justify="space-between" px="md" py="sm" style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
          <Text size="xs" c="dimmed">
            {t('classes.viewingCount', { count: classes.length, total: baseData.total })}
          </Text>
          {hasMore && (
            <Button variant="subtle" size="xs" onClick={handleLoadMore} loading={loadMoreFetcher.state !== 'idle'}>
              {t('classes.loadMore')}
            </Button>
          )}
        </Group>
      </Paper>

      <Modal
        opened={modalOpened}
        onClose={handleClose}
        title={modalMode === 'edit' ? t('classes.editTitle') : t('classes.addClass')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleSubmit}>
          <Stack gap="md">
            <input type="hidden" name="intent" value={modalMode === 'edit' ? 'update' : 'create'} />
            {modalMode === 'edit' && selectedClass && <input type="hidden" name="id" value={selectedClass.id} />}
            <TextInput label={t('classes.nameLabel')} name="name" value={name} onChange={(event) => setName(event.currentTarget.value)} required autoFocus />
            <Select
              label={t('classes.stageLabel')}
              name="stage"
              data={stageOptions}
              value={stage}
              onChange={(value) => { if (value && isStage(value)) setStage(value); }}
              allowDeselect={false}
              required
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>{modalMode === 'edit' ? t('classes.saveEdit') : t('classes.saveCreate')}</Button>
              <Button variant="default" onClick={handleClose} type="button">{t('classes.cancel')}</Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Stack>
  );
}
