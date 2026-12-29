import {
  ActionIcon,
  Box,
  Button,
  Group,
  Modal,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { DateInput } from '@mantine/dates';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Form,
  useActionData,
  useFetcher,
  useLoaderData,
  useNavigation,
} from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireUserId } from '~/session.server';
import { notify } from '~/utils/notify';
import { confirmAction } from '~/utils/confirm';
import { isValidDate } from '~/study-years.form';

type ClassStage = 'primary' | 'secondary';

const STAGES: ClassStage[] = ['primary', 'secondary'];

function isStage(value: string): value is ClassStage {
  return STAGES.includes(value as ClassStage);
}

interface SettingDetail {
  id: number;
  name: string;
}

interface StudyYearRow {
  id: number;
  year_no: number;
  name: string;
  first_semester_date: string;
  second_semester_date: string;
}

interface ClassRow {
  id: number;
  name: string;
  code: number;
  stage: ClassStage;
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireUserId(request);
  const settingId = Number(params.settingId);
  if (!Number.isInteger(settingId) || settingId <= 0) {
    throw new Response('Not Found', { status: 404 });
  }
  const setting = await db
    .selectFrom('settings')
    .select(['id', 'name'])
    .where('id', '=', settingId)
    .executeTakeFirst();
  if (!setting) {
    throw new Response('Not Found', { status: 404 });
  }
  const studyYears = await db
    .selectFrom('study_years')
    .select(['id', 'year_no', 'name', 'first_semester_date', 'second_semester_date'])
    .where('setting_id', '=', setting.id)
    .orderBy('year_no', 'asc')
    .execute();
  const classes = await db
    .selectFrom('classes')
    .select(['id', 'name', 'code', 'stage'])
    .where('setting_id', '=', setting.id)
    .orderBy('id', 'asc')
    .execute();
  return { setting, studyYears, classes };
}

async function readScopedStudyYearValues(formData: FormData, expectedSettingId: number) {
  const yearNoText = String(formData.get('year_no') || '').trim();
  const name = String(formData.get('name') || '').trim();
  const firstSemesterDate = String(formData.get('first_semester_date') || '').trim();
  const secondSemesterDate = String(formData.get('second_semester_date') || '').trim();
  const settingIdText = String(formData.get('setting_id') || '').trim();

  if (!yearNoText || !name || !firstSemesterDate || !secondSemesterDate || !settingIdText) {
    return { error: 'studyYears.errors.required' as const };
  }
  if (!/^\d+$/.test(yearNoText) || !Number.isSafeInteger(Number(yearNoText)) || Number(yearNoText) <= 0) {
    return { error: 'studyYears.errors.invalidYear' as const };
  }
  if (!isValidDate(firstSemesterDate) || !isValidDate(secondSemesterDate)) {
    return { error: 'studyYears.errors.required' as const };
  }
  const settingId = Number(settingIdText);
  if (!/^\d+$/.test(settingIdText) || !Number.isSafeInteger(settingId) || settingId <= 0) {
    return { error: 'studyYears.errors.invalidSetting' as const };
  }
  if (settingId !== expectedSettingId) {
    return { error: 'studyYears.errors.invalidSetting' as const };
  }
  return {
    values: {
      year_no: Number(yearNoText),
      name,
      first_semester_date: firstSemesterDate,
      second_semester_date: secondSemesterDate,
      setting_id: settingId,
    },
  };
}

async function readScopedClassValues(formData: FormData, expectedSettingId: number) {
  const name = String(formData.get('name') || '').trim();
  const codeText = String(formData.get('code') || '').trim();
  const stageValue = String(formData.get('stage') || '').trim();
  if (!name || !isStage(stageValue) || !codeText) {
    return { error: 'classes.errors.required' as const };
  }
  if (!/^\d+$/.test(codeText) || !Number.isSafeInteger(Number(codeText)) || Number(codeText) <= 0) {
    return { error: 'classes.errors.invalidCode' as const };
  }
  const settingIdText = String(formData.get('setting_id') || '').trim();
  if (!/^\d+$/.test(settingIdText) || !Number.isSafeInteger(Number(settingIdText)) || Number(settingIdText) <= 0) {
    return { error: 'classes.errors.invalidSetting' as const };
  }
  const settingId = Number(settingIdText);
  if (settingId !== expectedSettingId) {
    return { error: 'classes.errors.invalidSetting' as const };
  }
  return {
    values: {
      name,
      code: Number(codeText),
      stage: stageValue,
      setting_id: settingId,
    },
  };
}

export async function action({ request, params }: ActionFunctionArgs) {
  await requireUserId(request);
  const settingId = Number(params.settingId);
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'delete') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'studyYears.errors.invalidId' };
    }
    await db.deleteFrom('study_years').where('id', '=', id).execute();
    return { success: true as const, intent };
  }

  if (intent === 'create' || intent === 'update') {
    const result = await readScopedStudyYearValues(formData, settingId);
    if ('error' in result) {
      return result;
    }
    if (intent === 'create') {
      await db.insertInto('study_years').values(result.values).execute();
      return { success: true as const, intent };
    }
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'studyYears.errors.invalidId' };
    }
    await db
      .updateTable('study_years')
      .set(result.values)
      .where('id', '=', id)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'deleteClass') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'classes.errors.invalidId' };
    }
    await db.deleteFrom('classes').where('id', '=', id).execute();
    return { success: true as const, intent };
  }

  if (intent === 'createClass' || intent === 'updateClass') {
    const result = await readScopedClassValues(formData, settingId);
    if ('error' in result) {
      return result;
    }
    if (intent === 'createClass') {
      await db.insertInto('classes').values(result.values).execute();
      return { success: true as const, intent };
    }
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'classes.errors.invalidId' };
    }
    await db
      .updateTable('classes')
      .set(result.values)
      .where('id', '=', id)
      .execute();
    return { success: true as const, intent };
  }

  return { error: 'studyYears.errors.unknownIntent' };
}

export default function SettingsDetailPage() {
  const { t } = useTranslation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const deleteFetcher = useFetcher<typeof action>();
  const classDeleteFetcher = useFetcher<typeof action>();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedStudyYear, setSelectedStudyYear] = useState<StudyYearRow | null>(null);
  const [yearNo, setYearNo] = useState('');
  const [name, setName] = useState('');
  const [firstSemesterDate, setFirstSemesterDate] = useState<string | null>(null);
  const [secondSemesterDate, setSecondSemesterDate] = useState<string | null>(null);
  const [classModalOpened, { open: openClassModal, close: classCloseModal }] = useDisclosure(false);
  const [classModalMode, setClassModalMode] = useState<'create' | 'edit'>('create');
  const [selectedClass, setSelectedClass] = useState<ClassRow | null>(null);
  const [className, setClassName] = useState('');
  const [classCode, setClassCode] = useState('');
  const [classStage, setClassStage] = useState<ClassStage>('primary');
  const navigation = useNavigation();
  const isSaving = navigation.state === 'submitting';

  const setting = loaderData.setting;
  const studyYears = loaderData.studyYears;
  const classes = loaderData.classes;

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

  useEffect(() => {
    const data = classDeleteFetcher.data;
    if (!data || !('success' in data) || !data.success || data.intent !== 'deleteClass') {
      return;
    }
    notify.success(t('classes.notify.delete'));
  }, [classDeleteFetcher.data]);

  function startCreate() {
    setModalMode('create');
    setSelectedStudyYear(null);
    setYearNo('');
    setName('');
    setFirstSemesterDate(null);
    setSecondSemesterDate(null);
    openModal();
  }

  function startEdit(studyYear: StudyYearRow) {
    setModalMode('edit');
    setSelectedStudyYear(studyYear);
    setYearNo(String(studyYear.year_no));
    setName(studyYear.name);
    setFirstSemesterDate(studyYear.first_semester_date);
    setSecondSemesterDate(studyYear.second_semester_date);
    openModal();
  }

  async function startDelete(studyYear: StudyYearRow) {
    if (await confirmAction(t('studyYears.confirm.title'), t('studyYears.confirm.message'))) {
      deleteFetcher.submit(
        { intent: 'delete', id: String(studyYear.id) },
        { method: 'post' },
      );
    }
  }

  function startClassCreate() {
    setClassModalMode('create');
    setSelectedClass(null);
    setClassName('');
    setClassCode('');
    setClassStage('primary');
    openClassModal();
  }

  function startClassEdit(classRow: ClassRow) {
    setClassModalMode('edit');
    setSelectedClass(classRow);
    setClassName(classRow.name);
    setClassCode(String(classRow.code));
    setClassStage(classRow.stage);
    openClassModal();
  }

  async function startClassDelete(classRow: ClassRow) {
    if (await confirmAction(t('classes.confirm.title'), t('classes.confirm.message'))) {
      classDeleteFetcher.submit(
        { intent: 'deleteClass', id: String(classRow.id) },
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

  function handleClassSubmit(event: FormEvent<HTMLFormElement>) {
    if (!className.trim() || !isStage(classStage) || !/^\d+$/.test(classCode.trim()) || Number(classCode) <= 0) {
      event.preventDefault();
    }
  }

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('settings.title')}</Title>

      <Paper withBorder radius="sm" p="lg">
        <Stack gap="md">
          <Title order={4}>{t('settings.columnName')}</Title>
          <Text size="lg" fw={500}>{setting.name}</Text>
        </Stack>
      </Paper>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="space-between" align="flex-start">
            <Box>
              <Text size="sm" c="dimmed" mb={4}>
                {t('studyYears.title')}
              </Text>
            </Box>
            <Button leftSection={<IconPlus size={17} />} onClick={startCreate}>
              {t('studyYears.add')}
            </Button>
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

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="space-between" align="flex-start">
            <Box>
              <Text size="sm" c="dimmed" mb={4}>
                {t('classes.title')}
              </Text>
            </Box>
            <Button leftSection={<IconPlus size={17} />} onClick={startClassCreate}>
              {t('classes.addClass')}
            </Button>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('classes.columnCode')}</Table.Th>
                <Table.Th>{t('classes.columnName')}</Table.Th>
                <Table.Th>{t('classes.columnStage')}</Table.Th>
                <Table.Th w={100}>{t('classes.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {classes.map((classRow) => (
                <Table.Tr key={classRow.id}>
                  <Table.Td>{classRow.code}</Table.Td>
                  <Table.Td>{classRow.name}</Table.Td>
                  <Table.Td>{t(`classes.stage.${classRow.stage}`)}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('classes.edit')}>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          aria-label={t('classes.edit')}
                          onClick={() => startClassEdit(classRow)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('classes.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('classes.delete')}
                          onClick={() => startClassDelete(classRow)}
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
                  <Table.Td colSpan={4}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('classes.empty')}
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
              value={modalMode === 'edit' ? 'update' : 'create'}
            />
            {modalMode === 'edit' && selectedStudyYear && (
              <input type="hidden" name="id" value={selectedStudyYear.id} />
            )}
            <input type="hidden" name="setting_id" value={String(setting.id)} />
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

      <Modal
        opened={classModalOpened}
        onClose={classCloseModal}
        title={classModalMode === 'edit' ? t('classes.editTitle') : t('classes.addClass')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleClassSubmit}>
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={classModalMode === 'edit' ? 'updateClass' : 'createClass'}
            />
            {classModalMode === 'edit' && selectedClass && (
              <input type="hidden" name="id" value={selectedClass.id} />
            )}
            <input type="hidden" name="setting_id" value={String(setting.id)} />
            <TextInput
              label={t('classes.nameLabel')}
              name="name"
              value={className}
              onChange={(event) => setClassName(event.currentTarget.value)}
              required
              autoFocus
            />
            <TextInput
              label={t('classes.codeLabel')}
              name="code"
              type="number"
              min={1}
              value={classCode}
              onChange={(event) => setClassCode(event.currentTarget.value)}
              required
            />
            <Select
              label={t('classes.stageLabel')}
              name="stage"
              data={[
                { value: 'primary', label: t('classes.stage.primary') },
                { value: 'secondary', label: t('classes.stage.secondary') },
              ]}
              value={classStage}
              onChange={(value) => { if (value) setClassStage(value as ClassStage); }}
              allowDeselect={false}
              required
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {classModalMode === 'edit' ? t('classes.saveEdit') : t('classes.saveCreate')}
              </Button>
              <Button variant="default" onClick={classCloseModal} type="button">
                {t('classes.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Stack>
  );
}
