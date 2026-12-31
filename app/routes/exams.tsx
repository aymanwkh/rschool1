import {
  ActionIcon,
  Button,
  Group,
  Modal,
  Paper,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useEffect, useState } from 'react';
import { Form, useActionData, useFetcher, useLoaderData, useNavigation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireAuthMiddleware, userContext } from '~/session.server';
import { confirmAction } from '~/utils/confirm';
import { notify } from '~/utils/notify';
import type { Route } from './+types/exams';

interface ExamRow {
  id: number;
  name: string;
  percent: number;
}

export const middleware = [requireAuthMiddleware];

export async function loader({ context }: Route.LoaderArgs) {
  const user = context.get(userContext);
  if (!user?.schoolId) {
    throw new Response('Not Found', { status: 404 });
  }

  const exams = await db
    .selectFrom('exams')
    .select(['id', 'name', 'percent'])
    .where('school_id', '=', user.schoolId)
    .orderBy('id', 'asc')
    .execute();

  return { exams };
}

function readExamValues(formData: FormData) {
  const name = String(formData.get('name') || '').trim();
  const percentText = String(formData.get('percent') || '').trim();
  const percent = Number(percentText);
  if (!name || !percentText) {
    return { error: 'exams.errors.required' as const };
  }
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    return { error: 'exams.errors.invalidPercent' as const };
  }
  return { values: { name, percent } };
}

export async function action({ context, request }: Route.ActionArgs) {
  const user = context.get(userContext);
  if (!user?.schoolId) {
    throw new Response('Not Found', { status: 404 });
  }
  const schoolId = user.schoolId;
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'createExam' || intent === 'updateExam') {
    const result = readExamValues(formData);
    if ('error' in result) {
      return result;
    }
    if (intent === 'createExam') {
      await db
        .insertInto('exams')
        .values({ ...result.values, school_id: schoolId })
        .execute();
      return { success: true as const, intent };
    }

    const id = Number(formData.get('id'));
    if (!Number.isSafeInteger(id) || id <= 0) {
      return { error: 'exams.errors.invalidId' };
    }
    await db
      .updateTable('exams')
      .set(result.values)
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'deleteExam') {
    const id = Number(formData.get('id'));
    if (!Number.isSafeInteger(id) || id <= 0) {
      return { error: 'exams.errors.invalidId' };
    }
    await db
      .deleteFrom('exams')
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  return { error: 'exams.errors.unknownIntent' };
}

export default function ExamsPage() {
  const { t } = useTranslation();
  const { exams } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const deleteFetcher = useFetcher<typeof action>();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedExam, setSelectedExam] = useState<ExamRow | null>(null);
  const [examName, setExamName] = useState('');
  const [examPercent, setExamPercent] = useState('');
  const navigation = useNavigation();
  const isSaving = navigation.state === 'submitting';

  useEffect(() => {
    if (actionData && 'success' in actionData && actionData.success) {
      closeModal();
      notify.success(
        t(actionData.intent === 'createExam' ? 'exams.notify.create' : 'exams.notify.update'),
      );
    } else if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData, closeModal, t]);

  useEffect(() => {
    const data = deleteFetcher.data;
    if (data && 'success' in data && data.success) {
      notify.success(t('exams.notify.delete'));
    } else if (data && 'error' in data && typeof data.error === 'string') {
      notify.error(t(data.error));
    }
  }, [deleteFetcher.data, t]);

  function startCreate() {
    setModalMode('create');
    setSelectedExam(null);
    setExamName('');
    setExamPercent('');
    openModal();
  }

  function startEdit(exam: ExamRow) {
    setModalMode('edit');
    setSelectedExam(exam);
    setExamName(exam.name);
    setExamPercent(String(exam.percent));
    openModal();
  }

  async function startDelete(exam: ExamRow) {
    if (await confirmAction(t('exams.confirm.title'), t('exams.confirm.message'))) {
      deleteFetcher.submit(
        { intent: 'deleteExam', id: String(exam.id) },
        { method: 'post' },
      );
    }
  }

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('exams.title')}</Title>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="flex-end">
            <ActionIcon
              size={42}
              variant="light"
              aria-label={t('exams.add')}
              onClick={startCreate}
            >
              <IconPlus size={20} />
            </ActionIcon>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('exams.columnName')}</Table.Th>
                <Table.Th>{t('exams.columnPercent')}</Table.Th>
                <Table.Th w={100}>{t('exams.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {exams.map((exam) => (
                <Table.Tr key={exam.id}>
                  <Table.Td>{exam.name}</Table.Td>
                  <Table.Td>{exam.percent}%</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('exams.edit')}>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          aria-label={t('exams.edit')}
                          onClick={() => startEdit(exam)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('exams.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('exams.delete')}
                          onClick={() => startDelete(exam)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {exams.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={3}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('exams.empty')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>

      <Modal
        opened={modalOpened}
        onClose={closeModal}
        title={modalMode === 'edit' ? t('exams.edit') : t('exams.add')}
        centered
        size="md"
      >
        <Form method="post">
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={modalMode === 'edit' ? 'updateExam' : 'createExam'}
            />
            {modalMode === 'edit' && selectedExam && (
              <input type="hidden" name="id" value={selectedExam.id} />
            )}
            <TextInput
              label={t('exams.nameLabel')}
              name="name"
              value={examName}
              onChange={(event) => setExamName(event.currentTarget.value)}
              required
              autoFocus
            />
            <TextInput
              label={t('exams.percentLabel')}
              name="percent"
              type="number"
              min={0}
              max={100}
              step="any"
              value={examPercent}
              onChange={(event) => setExamPercent(event.currentTarget.value)}
              required
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {modalMode === 'edit' ? t('exams.saveEdit') : t('exams.saveCreate')}
              </Button>
              <Button variant="default" onClick={closeModal} type="button">
                {t('exams.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Stack>
  );
}
