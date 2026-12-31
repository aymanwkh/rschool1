import {
  ActionIcon,
  Box,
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
import { useEffect, useState, type FormEvent } from 'react';
import {
  Form,
  Link,
  useActionData,
  useFetcher,
  useLoaderData,
  useNavigation,
} from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireUser } from '~/session.server';
import { notify } from '~/utils/notify';
import { confirmAction } from '~/utils/confirm';

interface ProgramRow {
  id: number;
  name: string;
}

interface BranchRow {
  id: number;
  name: string;
  address: string;
}

async function requireSchoolAccess(request: Request, schoolId: number) {
  const user = await requireUser(request);
  if (user.role !== 'system_admin' && user.role !== 'manager') {
    throw new Response('Forbidden', { status: 403 });
  }
  if (user.role === 'manager' && user.schoolId !== schoolId) {
    throw new Response('Forbidden', { status: 403 });
  }
  return user;
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const schoolId = Number(params.schoolId);
  if (!Number.isInteger(schoolId) || schoolId <= 0) {
    throw new Response('Not Found', { status: 404 });
  }
  const user = await requireSchoolAccess(request, schoolId);
  const school = await db
    .selectFrom('schools')
    .select([
      'id',
      'name',
      'admin_email',
      'expire_date',
      'multi_branch',
      'multi_program',
      'address',
      'logo',
    ])
    .where('id', '=', schoolId)
    .executeTakeFirst();
  if (!school) {
    throw new Response('Not Found', { status: 404 });
  }
  const [
    programs,
    branches,
  ] = await Promise.all([
    db
      .selectFrom('programs')
      .select(['id', 'name'])
      .where('school_id', '=', school.id)
      .orderBy('id', 'asc')
      .execute(),
    db
      .selectFrom('branches')
      .select(['id', 'name', 'address'])
      .where('school_id', '=', school.id)
      .orderBy('id', 'asc')
      .execute(),
  ]);
  return {
    school,
    programs,
    branches,
    canEditSchool: user.role === 'system_admin',
  };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const schoolId = Number(params.schoolId);
  if (!Number.isInteger(schoolId) || schoolId <= 0) {
    throw new Response('Not Found', { status: 404 });
  }
  await requireSchoolAccess(request, schoolId);
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'deleteProgram') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'programs.errors.invalidId' };
    }
    await db.deleteFrom('programs').where('id', '=', id).where('school_id', '=', schoolId).execute();
    return { success: true as const, intent };
  }

  if (intent === 'createProgram' || intent === 'updateProgram') {
    const name = String(formData.get('name') || '').trim();
    if (!name) {
      return { error: 'programs.errors.required' };
    }
    if (intent === 'createProgram') {
      await db.insertInto('programs').values({ name, school_id: schoolId }).execute();
      return { success: true as const, intent };
    }
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'programs.errors.invalidId' };
    }
    await db
      .updateTable('programs')
      .set({ name })
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'deleteBranch') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'branches.errors.invalidId' };
    }
    await db.deleteFrom('branches').where('id', '=', id).where('school_id', '=', schoolId).execute();
    return { success: true as const, intent };
  }

  if (intent === 'createBranch' || intent === 'updateBranch') {
    const name = String(formData.get('name') || '').trim();
    const address = String(formData.get('address') || '').trim();
    if (!name) {
      return { error: 'branches.errors.required' };
    }
    if (intent === 'createBranch') {
      await db.insertInto('branches').values({ name, school_id: schoolId, address }).execute();
      return { success: true as const, intent };
    }
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'branches.errors.invalidId' };
    }
    await db
      .updateTable('branches')
      .set({ name, address })
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  return { error: 'schools.errors.unknownIntent' };
}

export default function SchoolDetailPage() {
  const { t } = useTranslation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const programDeleteFetcher = useFetcher<typeof action>();
  const branchDeleteFetcher = useFetcher<typeof action>();
  const [programModalOpened, { open: openProgramModal, close: programCloseModal }] = useDisclosure(false);
  const [programModalMode, setProgramModalMode] = useState<'create' | 'edit'>('create');
  const [selectedProgram, setSelectedProgram] = useState<ProgramRow | null>(null);
  const [programName, setProgramName] = useState('');
  const [branchModalOpened, { open: openBranchModal, close: branchCloseModal }] = useDisclosure(false);
  const [branchModalMode, setBranchModalMode] = useState<'create' | 'edit'>('create');
  const [selectedBranch, setSelectedBranch] = useState<BranchRow | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const navigation = useNavigation();
  const isSaving = navigation.state === 'submitting';

  const school = loaderData.school;
  const programs = loaderData.programs;
  const branches = loaderData.branches;

  useEffect(() => {
    if (!actionData || !('success' in actionData) || !actionData.success) {
      return;
    }
    if (actionData.intent === 'createProgram' || actionData.intent === 'updateProgram') {
      programCloseModal();
      notify.success(t(actionData.intent === 'createProgram' ? 'programs.notify.create' : 'programs.notify.update'));
    } else if (actionData.intent === 'createBranch' || actionData.intent === 'updateBranch') {
      branchCloseModal();
      notify.success(t(actionData.intent === 'createBranch' ? 'branches.notify.create' : 'branches.notify.update'));
    }
  }, [
    actionData,
    branchCloseModal,
    programCloseModal,
    t,
  ]);

  useEffect(() => {
    if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData]);

  useEffect(() => {
    const data = programDeleteFetcher.data;
    if (!data || !('success' in data) || !data.success || data.intent !== 'deleteProgram') {
      return;
    }
    notify.success(t('programs.notify.delete'));
  }, [programDeleteFetcher.data]);

  useEffect(() => {
    const data = branchDeleteFetcher.data;
    if (!data || !('success' in data) || !data.success || data.intent !== 'deleteBranch') {
      return;
    }
    notify.success(t('branches.notify.delete'));
  }, [branchDeleteFetcher.data]);

  function startProgramCreate() {
    setProgramModalMode('create');
    setSelectedProgram(null);
    setProgramName('');
    openProgramModal();
  }

  function startProgramEdit(program: ProgramRow) {
    setProgramModalMode('edit');
    setSelectedProgram(program);
    setProgramName(program.name);
    openProgramModal();
  }

  async function startProgramDelete(program: ProgramRow) {
    if (await confirmAction(t('programs.confirm.title'), t('programs.confirm.message'))) {
      programDeleteFetcher.submit(
        { intent: 'deleteProgram', id: String(program.id) },
        { method: 'post' },
      );
    }
  }

  function handleProgramSubmit(event: FormEvent<HTMLFormElement>) {
    if (!programName.trim()) {
      event.preventDefault();
    }
  }

  function startBranchCreate() {
    setBranchModalMode('create');
    setSelectedBranch(null);
    setBranchName('');
    setBranchAddress('');
    openBranchModal();
  }

  function startBranchEdit(branch: BranchRow) {
    setBranchModalMode('edit');
    setSelectedBranch(branch);
    setBranchName(branch.name);
    setBranchAddress(branch.address);
    openBranchModal();
  }

  async function startBranchDelete(branch: BranchRow) {
    if (await confirmAction(t('branches.confirm.title'), t('branches.confirm.message'))) {
      branchDeleteFetcher.submit(
        { intent: 'deleteBranch', id: String(branch.id) },
        { method: 'post' },
      );
    }
  }

  function handleBranchSubmit(event: FormEvent<HTMLFormElement>) {
    if (!branchName.trim()) {
      event.preventDefault();
    }
  }

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('schools.title')}</Title>

      <Paper withBorder radius="sm" p="lg">
        <Stack gap="md">
          <Group justify="space-between" align="center">
            <Title order={4}>{t('schools.columnName')}</Title>
            {loaderData.canEditSchool && (
              <Tooltip label={t('schools.edit')}>
                <ActionIcon
                  component={Link}
                  to={`/dashboard/schools/form/${school.id}`}
                  variant="subtle"
                  color="blue"
                  aria-label={t('schools.edit')}
                >
                  <IconEdit size={17} />
                </ActionIcon>
              </Tooltip>
            )}
          </Group>
          <Group align="flex-start" gap="lg" wrap="wrap">
            {school.logo && (
              <img
                src={school.logo}
                alt={school.name}
                style={{
                  width: 80,
                  height: 80,
                  objectFit: 'contain',
                  border: '1px solid var(--mantine-color-default-border)',
                  borderRadius: 6,
                }}
              />
            )}
            <Stack gap="xs">
              <Text size="lg" fw={500}>{school.name}</Text>
              <Group gap="lg" wrap="wrap">
                <Text size="sm">
                  {t('schools.adminEmailLabel')}: {school.admin_email || '—'}
                </Text>
                <Text size="sm">
                  {t('schools.columnExpireDate')}: {school.expire_date || '—'}
                </Text>
                <Text size="sm">
                  {t('schools.columnMultiBranch')}:{' '}
                  {school.multi_branch === 'yes' ? t('schools.yes') : t('schools.no')}
                </Text>
                <Text size="sm">
                  {t('schools.columnMultiProgram')}:{' '}
                  {school.multi_program === 'yes' ? t('schools.yes') : t('schools.no')}
                </Text>
                <Text size="sm">
                  {t('schools.columnAddress')}: {school.address || '—'}
                </Text>
              </Group>
            </Stack>
          </Group>
        </Stack>
      </Paper>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="space-between" align="flex-start">
            <Box>
              <Text size="sm" c="dimmed" mb={4}>
                {t('programs.title')}
              </Text>
            </Box>
            <ActionIcon
              size={42}
              variant="light"
              aria-label={t('programs.add')}
              onClick={startProgramCreate}
            >
              <IconPlus size={20} />
            </ActionIcon>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('programs.columnName')}</Table.Th>
                <Table.Th w={100}>{t('programs.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {programs.map((program) => (
                <Table.Tr key={program.id}>
                  <Table.Td>{program.name}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('programs.edit')}>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          aria-label={t('programs.edit')}
                          onClick={() => startProgramEdit(program)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('programs.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('programs.delete')}
                          onClick={() => startProgramDelete(program)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {programs.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={2}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('programs.empty')}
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
                {t('branches.title')}
              </Text>
            </Box>
            <ActionIcon
              size={42}
              variant="light"
              aria-label={t('branches.add')}
              onClick={startBranchCreate}
            >
              <IconPlus size={20} />
            </ActionIcon>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('branches.columnName')}</Table.Th>
                <Table.Th>{t('branches.columnAddress')}</Table.Th>
                <Table.Th w={100}>{t('branches.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {branches.map((branch) => (
                <Table.Tr key={branch.id}>
                  <Table.Td>{branch.name}</Table.Td>
                  <Table.Td>{branch.address}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('branches.edit')}>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          aria-label={t('branches.edit')}
                          onClick={() => startBranchEdit(branch)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('branches.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('branches.delete')}
                          onClick={() => startBranchDelete(branch)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {branches.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={3}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('branches.empty')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>

      <Modal
        opened={programModalOpened}
        onClose={programCloseModal}
        title={programModalMode === 'edit' ? t('programs.edit') : t('programs.add')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleProgramSubmit}>
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={programModalMode === 'edit' ? 'updateProgram' : 'createProgram'}
            />
            {programModalMode === 'edit' && selectedProgram && (
              <input type="hidden" name="id" value={selectedProgram.id} />
            )}
            <TextInput
              label={t('programs.nameLabel')}
              name="name"
              value={programName}
              onChange={(event) => setProgramName(event.currentTarget.value)}
              required
              autoFocus
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {programModalMode === 'edit' ? t('programs.saveEdit') : t('programs.saveCreate')}
              </Button>
              <Button variant="default" onClick={programCloseModal} type="button">
                {t('programs.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>

      <Modal
        opened={branchModalOpened}
        onClose={branchCloseModal}
        title={branchModalMode === 'edit' ? t('branches.edit') : t('branches.add')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleBranchSubmit}>
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={branchModalMode === 'edit' ? 'updateBranch' : 'createBranch'}
            />
            {branchModalMode === 'edit' && selectedBranch && (
              <input type="hidden" name="id" value={selectedBranch.id} />
            )}
            <TextInput
              label={t('branches.nameLabel')}
              name="name"
              value={branchName}
              onChange={(event) => setBranchName(event.currentTarget.value)}
              required
              autoFocus
            />
            <TextInput
              label={t('branches.addressLabel')}
              name="address"
              value={branchAddress}
              onChange={(event) => setBranchAddress(event.currentTarget.value)}
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {branchModalMode === 'edit' ? t('branches.saveEdit') : t('branches.saveCreate')}
              </Button>
              <Button variant="default" onClick={branchCloseModal} type="button">
                {t('branches.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>

    </Stack>
  );
}
