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
import { DateInput } from '@mantine/dates';
import { useDisclosure } from '@mantine/hooks';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Form,
  Link,
  useActionData,
  useFetcher,
  useLoaderData,
  useNavigation,
} from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireAuthMiddleware, userContext } from '~/session.server';
import { confirmAction } from '~/utils/confirm';
import { isValidDate } from '~/utils/dates';
import { notify } from '~/utils/notify';
import type { Route } from './+types/study-years';

interface StudyYearRow {
  id: number;
  year_no: number;
  name: string;
  first_semester_date: string;
  second_semester_date: string;
}
export const middleware = [requireAuthMiddleware];

function readStudyYearValues(formData: FormData) {
  const yearNoText = String(formData.get('year_no') || '').trim();
  const name = String(formData.get('name') || '').trim();
  const firstSemesterDate = String(formData.get('first_semester_date') || '').trim();
  const secondSemesterDate = String(formData.get('second_semester_date') || '').trim();

  if (!yearNoText || !name || !firstSemesterDate || !secondSemesterDate) {
    return { error: 'studyYears.errors.required' as const };
  }
  if (!/^\d+$/.test(yearNoText) || !Number.isSafeInteger(Number(yearNoText)) || Number(yearNoText) <= 0) {
    return { error: 'studyYears.errors.invalidYear' as const };
  }
  if (!isValidDate(firstSemesterDate) || !isValidDate(secondSemesterDate)) {
    return { error: 'studyYears.errors.required' as const };
  }

  return {
    values: {
      year_no: Number(yearNoText),
      name,
      first_semester_date: firstSemesterDate,
      second_semester_date: secondSemesterDate,
    },
  };
}

function isUniqueConstraintViolation(error: unknown) {
  return (
    error instanceof Error &&
    'code' in error &&
    error.code === 'SQLITE_CONSTRAINT_UNIQUE'
  );
}

export async function loader({ context }: Route.LoaderArgs) {
  const user = context.get(userContext);
  if (!user?.schoolId) {
    throw new Response('Not Found', { status: 404 });
  }
  const studyYears = await db
    .selectFrom('study_years')
    .select(['id', 'year_no', 'name', 'first_semester_date', 'second_semester_date'])
    .where('school_id', '=', user!.schoolId)
    .orderBy('year_no', 'asc')
    .execute();

  return { studyYears };
}

export async function action({ context, request }: Route.ActionArgs) {
  const user = context.get(userContext);
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'deleteYear') {
    const id = Number(formData.get('id'));
    if (!Number.isSafeInteger(id) || id <= 0) {
      return { error: 'studyYears.errors.invalidId' };
    }
    await db
      .deleteFrom('study_years')
      .where('id', '=', id)
      .where('school_id', '=', user!.schoolId)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'createYear' || intent === 'updateYear') {
    const result = readStudyYearValues(formData);
    if ('error' in result) {
      return result;
    }

    if (intent === 'createYear') {
      try {
        await db
          .insertInto('study_years')
          .values({ ...result.values, school_id: user!.schoolId! })
          .execute();
      } catch (error) {
        if (isUniqueConstraintViolation(error)) {
          return { error: 'studyYears.errors.duplicateYear' };
        }
        throw error;
      }
      return { success: true as const, intent };
    }

    const id = Number(formData.get('id'));
    if (!Number.isSafeInteger(id) || id <= 0) {
      return { error: 'studyYears.errors.invalidId' };
    }
    try {
      await db
        .updateTable('study_years')
        .set({ ...result.values, school_id: user!.schoolId! })
        .where('id', '=', id)
        .where('school_id', '=', user!.schoolId)
        .execute();
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        return { error: 'studyYears.errors.duplicateYear' };
      }
      throw error;
    }
    return { success: true as const, intent };
  }

  return { error: 'studyYears.errors.unknownIntent' };
}

export default function StudyYearsPage() {
  const { t } = useTranslation();
  const { studyYears } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const deleteFetcher = useFetcher<typeof action>();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedStudyYear, setSelectedStudyYear] = useState<StudyYearRow | null>(null);
  const [yearNo, setYearNo] = useState('');
  const [yearName, setYearName] = useState('');
  const [firstSemesterDate, setFirstSemesterDate] = useState<string | null>(null);
  const [secondSemesterDate, setSecondSemesterDate] = useState<string | null>(null);
  const navigation = useNavigation();
  const isSaving = navigation.state === 'submitting';

  useEffect(() => {
    if (actionData && 'success' in actionData && actionData.success) {
      closeModal();
      notify.success(
        t(actionData.intent === 'createYear' ? 'studyYears.notify.create' : 'studyYears.notify.update'),
      );
    } else if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData, closeModal, t]);

  useEffect(() => {
    const data = deleteFetcher.data;
    if (data && 'success' in data && data.success) {
      notify.success(t('studyYears.notify.delete'));
    } else if (data && 'error' in data && typeof data.error === 'string') {
      notify.error(t(data.error));
    }
  }, [deleteFetcher.data, t]);

  function startCreate() {
    setModalMode('create');
    setSelectedStudyYear(null);
    setYearNo('');
    setYearName('');
    setFirstSemesterDate(null);
    setSecondSemesterDate(null);
    openModal();
  }

  function startEdit(studyYear: StudyYearRow) {
    setModalMode('edit');
    setSelectedStudyYear(studyYear);
    setYearNo(String(studyYear.year_no));
    setYearName(studyYear.name);
    setFirstSemesterDate(studyYear.first_semester_date);
    setSecondSemesterDate(studyYear.second_semester_date);
    openModal();
  }

  async function startDelete(studyYear: StudyYearRow) {
    if (await confirmAction(t('studyYears.confirm.title'), t('studyYears.confirm.message'))) {
      deleteFetcher.submit(
        { intent: 'deleteYear', id: String(studyYear.id) },
        { method: 'post' },
      );
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (
      !/^\d+$/.test(yearNo.trim()) ||
      !Number.isSafeInteger(Number(yearNo)) ||
      Number(yearNo) <= 0 ||
      !yearName.trim() ||
      !firstSemesterDate ||
      !isValidDate(firstSemesterDate) ||
      !secondSemesterDate ||
      !isValidDate(secondSemesterDate)
    ) {
      event.preventDefault();
    }
  }

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('studyYears.title')}</Title>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
                    <Group justify="flex-end">
            <ActionIcon
              size={42}
              variant="light"
              aria-label={t('subjects.add')}
              onClick={startCreate}
            >
              <IconPlus size={20} />
            </ActionIcon>
          </Group>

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
                    <Text ta="center" c="dimmed" py="xl">
                      {t('studyYears.empty')}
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
        title={modalMode === 'edit' ? t('studyYears.editTitle') : t('studyYears.add')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleSubmit}>
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={modalMode === 'edit' ? 'updateYear' : 'createYear'}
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
              value={yearName}
              onChange={(event) => setYearName(event.currentTarget.value)}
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
