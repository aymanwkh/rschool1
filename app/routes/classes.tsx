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
import { useEffect, useState, type FormEvent } from 'react';
import { Form, useActionData, useFetcher, useLoaderData, useNavigation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireAuthMiddleware, userContext } from '~/session.server';
import { confirmAction } from '~/utils/confirm';
import { notify } from '~/utils/notify';
import type { Route } from './+types/classes';

type ClassStage = 'elementary' | 'primary' | 'secondary';

const STAGES: ClassStage[] = ['elementary', 'primary', 'secondary'];

function isStage(value: string): value is ClassStage {
  return STAGES.includes(value as ClassStage);
}

interface ClassRow {
  id: number;
  name: string;
  code: number;
  stage: ClassStage;
  branchIds: number[];
  programIds: number[];
}

interface BranchRow {
  id: number;
  name: string;
  address: string;
}

interface ProgramRow {
  id: number;
  name: string;
}

export const middleware = [requireAuthMiddleware];

export async function loader({ context }: Route.LoaderArgs) {
  const user = context.get(userContext);
  if (!user?.schoolId) {
    throw new Response('Not Found', { status: 404 });
  }

  const schoolId = user.schoolId;
  const [classRows, branches, programs, classBranchRows, classProgramRows] = await Promise.all([
    db
      .selectFrom('classes')
      .select(['id', 'name', 'code', 'stage'])
      .where('school_id', '=', schoolId)
      .orderBy('code', 'asc')
      .execute(),
    db
      .selectFrom('branches')
      .select(['id', 'name', 'address'])
      .where('school_id', '=', schoolId)
      .orderBy('name', 'asc')
      .execute(),
    db
      .selectFrom('programs')
      .select(['id', 'name'])
      .where('school_id', '=', schoolId)
      .orderBy('name', 'asc')
      .execute(),
    db
      .selectFrom('class_branches')
      .innerJoin('branches', 'branches.id', 'class_branches.branch_id')
      .select(['class_branches.class_id as class_id', 'class_branches.branch_id as branch_id'])
      .where('branches.school_id', '=', schoolId)
      .execute(),
    db
      .selectFrom('class_programs')
      .innerJoin('programs', 'programs.id', 'class_programs.program_id')
      .select(['class_programs.class_id as class_id', 'class_programs.program_id as program_id'])
      .where('programs.school_id', '=', schoolId)
      .execute(),
  ]);

  const branchIdsByClass = new Map<number, number[]>();
  for (const row of classBranchRows) {
    const ids = branchIdsByClass.get(row.class_id) ?? [];
    ids.push(row.branch_id);
    branchIdsByClass.set(row.class_id, ids);
  }
  const programIdsByClass = new Map<number, number[]>();
  for (const row of classProgramRows) {
    const ids = programIdsByClass.get(row.class_id) ?? [];
    ids.push(row.program_id);
    programIdsByClass.set(row.class_id, ids);
  }

  const classes: ClassRow[] = classRows.map((row) => ({
    ...row,
    branchIds: branchIdsByClass.get(row.id) ?? [],
    programIds: programIdsByClass.get(row.id) ?? [],
  }));

  return { classes, branches, programs };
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

function readClassValues(formData: FormData) {
  const name = String(formData.get('name') || '').trim();
  const codeText = String(formData.get('code') || '').trim();
  const stageValue = String(formData.get('stage') || '').trim();
  if (!name || !isStage(stageValue) || !codeText) {
    return { error: 'classes.errors.required' as const };
  }
  if (!/^\d+$/.test(codeText) || !Number.isSafeInteger(Number(codeText)) || Number(codeText) <= 0) {
    return { error: 'classes.errors.invalidCode' as const };
  }
  return {
    values: {
      name,
      code: Number(codeText),
      stage: stageValue,
    },
  };
}

async function readClassAssociations(formData: FormData, schoolId: number) {
  const branches = parseIdList(
    String(formData.get('branch_ids') || '[]'),
    'classes.errors.invalidBranches',
  );
  if ('error' in branches) {
    return { error: 'classes.errors.invalidBranches' } as const;
  }
  const programs = parseIdList(
    String(formData.get('program_ids') || '[]'),
    'classes.errors.invalidPrograms',
  );
  if ('error' in programs) {
    return { error: 'classes.errors.invalidPrograms' } as const;
  }

  const [validBranches, validPrograms] = await Promise.all([
    branches.ids.length === 0
      ? Promise.resolve([])
      : db
          .selectFrom('branches')
          .select('id')
          .where('id', 'in', branches.ids)
          .where('school_id', '=', schoolId)
          .execute(),
    programs.ids.length === 0
      ? Promise.resolve([])
      : db
          .selectFrom('programs')
          .select('id')
          .where('id', 'in', programs.ids)
          .where('school_id', '=', schoolId)
          .execute(),
  ]);
  if (validBranches.length !== branches.ids.length) {
    return { error: 'classes.errors.invalidBranches' } as const;
  }
  if (validPrograms.length !== programs.ids.length) {
    return { error: 'classes.errors.invalidPrograms' } as const;
  }
  return { branchIds: branches.ids, programIds: programs.ids } as const;
}

async function replaceClassAssociations(classId: number, branchIds: number[], programIds: number[]) {
  await db.deleteFrom('class_branches').where('class_id', '=', classId).execute();
  if (branchIds.length > 0) {
    await db
      .insertInto('class_branches')
      .values(branchIds.map((branch_id) => ({ class_id: classId, branch_id })))
      .execute();
  }
  await db.deleteFrom('class_programs').where('class_id', '=', classId).execute();
  if (programIds.length > 0) {
    await db
      .insertInto('class_programs')
      .values(programIds.map((program_id) => ({ class_id: classId, program_id })))
      .execute();
  }
}

function isUniqueConstraintViolation(error: unknown) {
  return (
    error instanceof Error &&
    'code' in error &&
    error.code === 'SQLITE_CONSTRAINT_UNIQUE'
  );
}

export async function action({ context, request }: Route.ActionArgs) {
  const user = context.get(userContext);
  if (!user?.schoolId) {
    throw new Response('Not Found', { status: 404 });
  }
  const schoolId = user.schoolId;
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'deleteClass') {
    const id = Number(formData.get('id'));
    if (!Number.isSafeInteger(id) || id <= 0) {
      return { error: 'classes.errors.invalidId' };
    }
    await db
      .deleteFrom('classes')
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'createClass' || intent === 'updateClass') {
    const result = readClassValues(formData);
    if ('error' in result) {
      return result;
    }
    const associations = await readClassAssociations(formData, schoolId);
    if ('error' in associations) {
      return associations;
    }

    let classId: number;
    if (intent === 'createClass') {
      try {
        const inserted = await db
          .insertInto('classes')
          .values({ ...result.values, school_id: schoolId })
          .returning('id')
          .executeTakeFirstOrThrow();
        classId = Number(inserted.id);
      } catch (error) {
        if (isUniqueConstraintViolation(error)) {
          return { error: 'classes.errors.duplicateCode' };
        }
        throw error;
      }
    } else {
      const id = Number(formData.get('id'));
      if (!Number.isSafeInteger(id) || id <= 0) {
        return { error: 'classes.errors.invalidId' };
      }
      try {
        await db
          .updateTable('classes')
          .set(result.values)
          .where('id', '=', id)
          .where('school_id', '=', schoolId)
          .execute();
      } catch (error) {
        if (isUniqueConstraintViolation(error)) {
          return { error: 'classes.errors.duplicateCode' };
        }
        throw error;
      }
      const existing = await db
        .selectFrom('classes')
        .select('id')
        .where('id', '=', id)
        .where('school_id', '=', schoolId)
        .executeTakeFirst();
      if (!existing) {
        return { error: 'classes.errors.invalidId' };
      }
      classId = id;
    }

    await replaceClassAssociations(classId, associations.branchIds, associations.programIds);
    return { success: true as const, intent };
  }

  return { error: 'classes.errors.unknownIntent' };
}

export default function ClassesPage() {
  const { t } = useTranslation();
  const { classes, branches, programs } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const deleteFetcher = useFetcher<typeof action>();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedClass, setSelectedClass] = useState<ClassRow | null>(null);
  const [className, setClassName] = useState('');
  const [classCode, setClassCode] = useState('');
  const [classStage, setClassStage] = useState<ClassStage>('primary');
  const [classBranchIds, setClassBranchIds] = useState<string[]>([]);
  const [classProgramIds, setClassProgramIds] = useState<string[]>([]);
  const navigation = useNavigation();
  const isSaving = navigation.state === 'submitting';

  useEffect(() => {
    if (actionData && 'success' in actionData && actionData.success) {
      closeModal();
      notify.success(
        t(actionData.intent === 'createClass' ? 'classes.notify.create' : 'classes.notify.update'),
      );
    } else if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData, closeModal, t]);

  useEffect(() => {
    const data = deleteFetcher.data;
    if (data && 'success' in data && data.success) {
      notify.success(t('classes.notify.delete'));
    } else if (data && 'error' in data && typeof data.error === 'string') {
      notify.error(t(data.error));
    }
  }, [deleteFetcher.data, t]);

  function startCreate() {
    setModalMode('create');
    setSelectedClass(null);
    setClassName('');
    setClassCode('');
    setClassStage('primary');
    setClassBranchIds([]);
    setClassProgramIds([]);
    openModal();
  }

  function startEdit(classRow: ClassRow) {
    setModalMode('edit');
    setSelectedClass(classRow);
    setClassName(classRow.name);
    setClassCode(String(classRow.code));
    setClassStage(classRow.stage);
    setClassBranchIds(classRow.branchIds.map(String));
    setClassProgramIds(classRow.programIds.map(String));
    openModal();
  }

  async function startDelete(classRow: ClassRow) {
    if (await confirmAction(t('classes.confirm.title'), t('classes.confirm.message'))) {
      deleteFetcher.submit(
        { intent: 'deleteClass', id: String(classRow.id) },
        { method: 'post' },
      );
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (
      !className.trim() ||
      !isStage(classStage) ||
      !/^\d+$/.test(classCode.trim()) ||
      Number(classCode) <= 0
    ) {
      event.preventDefault();
    }
  }

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('classes.title')}</Title>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="flex-end">
            <ActionIcon
              size={42}
              variant="light"
              aria-label={t('classes.addClass')}
              onClick={startCreate}
            >
              <IconPlus size={20} />
            </ActionIcon>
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
                          onClick={() => startEdit(classRow)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('classes.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('classes.delete')}
                          onClick={() => startDelete(classRow)}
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
        title={modalMode === 'edit' ? t('classes.editTitle') : t('classes.addClass')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleSubmit}>
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={modalMode === 'edit' ? 'updateClass' : 'createClass'}
            />
            {modalMode === 'edit' && selectedClass && (
              <input type="hidden" name="id" value={selectedClass.id} />
            )}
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
              onChange={(value) => {
                if (value && isStage(value)) setClassStage(value);
              }}
              allowDeselect={false}
              required
            />
            <input type="hidden" name="branch_ids" value={JSON.stringify(classBranchIds)} />
            <MultiSelect
              label={t('classes.branchesLabel')}
              placeholder={t('classes.branchesPlaceholder')}
              data={branches.map((branch: BranchRow) => ({
                value: String(branch.id),
                label: branch.name,
              }))}
              value={classBranchIds}
              onChange={setClassBranchIds}
              searchable
              clearable
              nothingFoundMessage={t('classes.nothingFound')}
            />
            <input type="hidden" name="program_ids" value={JSON.stringify(classProgramIds)} />
            <MultiSelect
              label={t('classes.programsLabel')}
              placeholder={t('classes.programsPlaceholder')}
              data={programs.map((program: ProgramRow) => ({
                value: String(program.id),
                label: program.name,
              }))}
              value={classProgramIds}
              onChange={setClassProgramIds}
              searchable
              clearable
              nothingFoundMessage={t('classes.nothingFound')}
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {modalMode === 'edit' ? t('classes.saveEdit') : t('classes.saveCreate')}
              </Button>
              <Button variant="default" onClick={closeModal} type="button">
                {t('classes.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Stack>
  );
}
