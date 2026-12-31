import {
  ActionIcon,
  Button,
  Group,
  Modal,
  MultiSelect,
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
import { useEffect, useState } from 'react';
import { Form, useActionData, useLoaderData, useNavigation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconEdit, IconPlus } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireAuthMiddleware, userContext } from '~/session.server';
import { notify } from '~/utils/notify';
import type { Route } from './+types/subjects';

interface SubjectRow {
  id: number;
  name: string;
  subject_type: 'single' | 'group';
  detailIds: number[];
  detailSubjects: { id: number; name: string }[];
}

export const middleware = [requireAuthMiddleware];

export async function loader({ context }: Route.LoaderArgs) {
  const user = context.get(userContext);
  if (!user?.schoolId) {
    throw new Response('Not Found', { status: 404 });
  }

  const schoolId = user.schoolId;
  const [subjectRows, subjectDetailRows] = await Promise.all([
    db
      .selectFrom('subjects')
      .select(['id', 'name', 'subject_type'])
      .where('school_id', '=', schoolId)
      .orderBy('name', 'asc')
      .execute(),
    db
      .selectFrom('subject_details')
      .innerJoin('subjects as master', 'master.id', 'subject_details.master_subject_id')
      .innerJoin('subjects as detail', 'detail.id', 'subject_details.detail_subject_id')
      .select([
        'subject_details.master_subject_id as master_subject_id',
        'subject_details.detail_subject_id as detail_subject_id',
        'detail.name as detail_name',
      ])
      .where('master.school_id', '=', schoolId)
      .where('detail.school_id', '=', schoolId)
      .orderBy('detail.name', 'asc')
      .execute(),
  ]);

  const detailIdsByMaster = new Map<number, number[]>();
  const detailNamesByMaster = new Map<number, { id: number; name: string }[]>();
  for (const row of subjectDetailRows) {
    const ids = detailIdsByMaster.get(row.master_subject_id) ?? [];
    ids.push(row.detail_subject_id);
    detailIdsByMaster.set(row.master_subject_id, ids);
    const details = detailNamesByMaster.get(row.master_subject_id) ?? [];
    details.push({ id: row.detail_subject_id, name: row.detail_name });
    detailNamesByMaster.set(row.master_subject_id, details);
  }

  const subjects: SubjectRow[] = subjectRows.map((row) => ({
    ...row,
    detailIds: detailIdsByMaster.get(row.id) ?? [],
    detailSubjects: detailNamesByMaster.get(row.id) ?? [],
  }));

  return { subjects };
}

function parseIdList(raw: string, error: string): { ids: number[] } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw || '[]');
  } catch {
    return { error };
  }
  if (!Array.isArray(parsed)) {
    return { error };
  }
  const ids: number[] = [];
  for (const value of parsed) {
    const id = Number(value);
    if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(id) || id <= 0) {
      return { error };
    }
    ids.push(id);
  }
  return { ids: Array.from(new Set(ids)) };
}

async function readSubjectValues(formData: FormData, schoolId: number) {
  const name = String(formData.get('name') || '').trim();
  const subjectTypeValue = String(formData.get('subject_type') || 'single').trim();
  if (!name) {
    return { error: 'subjects.errors.required' as const };
  }
  if (subjectTypeValue !== 'single' && subjectTypeValue !== 'group') {
    return { error: 'subjects.errors.invalidType' as const };
  }
  const subjectType: 'single' | 'group' = subjectTypeValue;

  let detailIds: number[] = [];
  if (subjectType === 'group') {
    const parsed = parseIdList(
      String(formData.get('detail_subject_ids') || '[]'),
      'subjects.errors.invalidDetails',
    );
    if ('error' in parsed) {
      return parsed;
    }
    detailIds = parsed.ids;
    if (detailIds.length === 0) {
      return { error: 'subjects.errors.detailsRequired' as const };
    }
    const validDetails = await db
      .selectFrom('subjects')
      .select('id')
      .where('id', 'in', detailIds)
      .where('school_id', '=', schoolId)
      .where('subject_type', '=', 'single')
      .execute();
    if (validDetails.length !== detailIds.length) {
      return { error: 'subjects.errors.invalidDetails' as const };
    }
  }

  return {
    values: { name, school_id: schoolId, subject_type: subjectType },
    detailIds,
  };
}

async function replaceSubjectDetails(subjectId: number, detailIds: number[]) {
  await db.deleteFrom('subject_details').where('master_subject_id', '=', subjectId).execute();
  if (detailIds.length > 0) {
    await db
      .insertInto('subject_details')
      .values(
        detailIds.map((detail_subject_id) => ({
          master_subject_id: subjectId,
          detail_subject_id,
        })),
      )
      .execute();
  }
}

export async function action({ context, request }: Route.ActionArgs) {
  const user = context.get(userContext);
  if (!user?.schoolId) {
    throw new Response('Not Found', { status: 404 });
  }
  const schoolId = user.schoolId;
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'createSubject' || intent === 'updateSubject') {
    const result = await readSubjectValues(formData, schoolId);
    if ('error' in result) {
      return result;
    }
    if (intent === 'createSubject') {
      await db.transaction().execute(async (trx) => {
        const inserted = await trx
          .insertInto('subjects')
          .values(result.values)
          .returning('id')
          .executeTakeFirstOrThrow();
        if (result.detailIds.length > 0) {
          await trx
            .insertInto('subject_details')
            .values(
              result.detailIds.map((detail_subject_id) => ({
                master_subject_id: inserted.id,
                detail_subject_id,
              })),
            )
            .execute();
        }
      });
      return { success: true as const, intent };
    }

    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'subjects.errors.invalidId' };
    }
    const existing = await db
      .selectFrom('subjects')
      .select('id')
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .executeTakeFirst();
    if (!existing) {
      return { error: 'subjects.errors.invalidId' };
    }
    await db
      .updateTable('subjects')
      .set(result.values)
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    await replaceSubjectDetails(id, result.detailIds);
    return { success: true as const, intent };
  }

  return { error: 'subjects.errors.unknownIntent' };
}

export default function SubjectsPage() {
  const { t } = useTranslation();
  const { subjects } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedSubject, setSelectedSubject] = useState<SubjectRow | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [subjectType, setSubjectType] = useState<'single' | 'group'>('single');
  const [subjectDetailIds, setSubjectDetailIds] = useState<string[]>([]);
  const navigation = useNavigation();
  const isSaving = navigation.state === 'submitting';

  useEffect(() => {
    if (actionData && 'success' in actionData && actionData.success) {
      closeModal();
      notify.success(
        t(actionData.intent === 'createSubject' ? 'subjects.notify.create' : 'subjects.notify.update'),
      );
    } else if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData, closeModal, t]);

  function startCreate() {
    setModalMode('create');
    setSelectedSubject(null);
    setSubjectName('');
    setSubjectType('single');
    setSubjectDetailIds([]);
    openModal();
  }

  function startEdit(subject: SubjectRow) {
    setModalMode('edit');
    setSelectedSubject(subject);
    setSubjectName(subject.name);
    setSubjectType(subject.subject_type);
    setSubjectDetailIds(subject.detailIds.map(String));
    openModal();
  }

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('subjects.title')}</Title>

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
                <Table.Th>{t('subjects.columnName')}</Table.Th>
                <Table.Th>{t('subjects.columnType')}</Table.Th>
                <Table.Th>{t('subjects.columnDetails')}</Table.Th>
                <Table.Th w={100}>{t('subjects.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {subjects.map((subject) => (
                <Table.Tr key={subject.id}>
                  <Table.Td>{subject.name}</Table.Td>
                  <Table.Td>
                    {t(subject.subject_type === 'group' ? 'subjects.typeGroup' : 'subjects.typeSingle')}
                  </Table.Td>
                  <Table.Td>
                    {subject.detailSubjects.length > 0
                      ? subject.detailSubjects.map((detail) => detail.name).join('، ')
                      : '—'}
                  </Table.Td>
                  <Table.Td>
                    <Tooltip label={t('subjects.edit')}>
                      <ActionIcon
                        variant="subtle"
                        color="blue"
                        aria-label={t('subjects.edit')}
                        onClick={() => startEdit(subject)}
                      >
                        <IconEdit size={17} />
                      </ActionIcon>
                    </Tooltip>
                  </Table.Td>
                </Table.Tr>
              ))}
              {subjects.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={4}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('subjects.empty')}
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
        title={modalMode === 'edit' ? t('subjects.edit') : t('subjects.add')}
        centered
        size="md"
      >
        <Form method="post">
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={modalMode === 'edit' ? 'updateSubject' : 'createSubject'}
            />
            {modalMode === 'edit' && selectedSubject && (
              <input type="hidden" name="id" value={selectedSubject.id} />
            )}
            <input
              type="hidden"
              name="detail_subject_ids"
              value={JSON.stringify(subjectDetailIds)}
            />
            <TextInput
              label={t('subjects.nameLabel')}
              name="name"
              value={subjectName}
              onChange={(event) => setSubjectName(event.currentTarget.value)}
              required
              autoFocus
            />
            <Select
              label={t('subjects.typeLabel')}
              name="subject_type"
              data={[
                { value: 'single', label: t('subjects.typeSingle') },
                { value: 'group', label: t('subjects.typeGroup') },
              ]}
              value={subjectType}
              onChange={(value) => {
                if (value === 'single' || value === 'group') {
                  setSubjectType(value);
                  if (value === 'single') setSubjectDetailIds([]);
                }
              }}
              allowDeselect={false}
            />
            {subjectType === 'group' && (
              <MultiSelect
                label={t('subjects.detailsLabel')}
                placeholder={t('subjects.detailsPlaceholder')}
                data={subjects
                  .filter(
                    (item) => item.subject_type === 'single' && item.id !== selectedSubject?.id,
                  )
                  .map((item) => ({
                    value: String(item.id),
                    label: item.name,
                  }))}
                value={subjectDetailIds}
                onChange={setSubjectDetailIds}
                searchable
                clearable
                nothingFoundMessage={t('classes.nothingFound')}
                required
              />
            )}
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {modalMode === 'edit' ? t('subjects.saveEdit') : t('subjects.saveCreate')}
              </Button>
              <Button variant="default" onClick={closeModal} type="button">
                {t('subjects.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Stack>
  );
}
