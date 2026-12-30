import { useEffect, useState } from 'react';
import {
  ActionIcon,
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
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { DateInput } from '@mantine/dates';
import { Form, Link, useActionData, useLoaderData, useNavigation } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconPlus } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireUserId } from '~/session.server';
import { isYesNo, readSchoolValues, type YesNo } from '~/schools.form';
import { notify } from '~/utils/notify';

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);
  const schools = await db
    .selectFrom('schools')
    .select(['id', 'name', 'expire_date', 'multi_branch', 'multi_program', 'address', 'logo'])
    .orderBy('id', 'asc')
    .execute();
  return { schools };
}

export async function action({ request }: ActionFunctionArgs) {
  await requireUserId(request);
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');
  if (intent !== 'create') {
    return { error: 'schools.errors.unknownIntent' };
  }

  const result = readSchoolValues(formData);
  if ('error' in result) {
    return result;
  }
  await db.insertInto('schools').values(result.values).execute();
  return { success: true as const };
}

export default function SchoolsPage() {
  const { t } = useTranslation();
  const { schools } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [name, setName] = useState('');
  const [expireDate, setExpireDate] = useState<string | null>(null);
  const [multiBranch, setMultiBranch] = useState<YesNo>('no');
  const [multiProgram, setMultiProgram] = useState<YesNo>('no');
  const [address, setAddress] = useState('');
  const [logo, setLogo] = useState('');
  const isSaving = navigation.state === 'submitting';

  useEffect(() => {
    if (actionData && 'success' in actionData && actionData.success) {
      closeModal();
      setName('');
      setExpireDate(null);
      setMultiBranch('no');
      setMultiProgram('no');
      setAddress('');
      setLogo('');
      notify.success(t('schools.notify.create'));
    }
  }, [actionData, closeModal, t]);

  useEffect(() => {
    if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData, t]);

  function startCreate() {
    setName('');
    setExpireDate(null);
    setMultiBranch('no');
    setMultiProgram('no');
    setAddress('');
    setLogo('');
    openModal();
  }

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('schools.title')}</Title>
      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="flex-end">
            <ActionIcon
              size={42}
              variant="light"
              aria-label={t('schools.add')}
              onClick={startCreate}
            >
              <IconPlus size={20} />
            </ActionIcon>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={120}>{t('schools.columnId')}</Table.Th>
                <Table.Th>{t('schools.columnName')}</Table.Th>
                <Table.Th>{t('schools.columnExpireDate')}</Table.Th>
                <Table.Th>{t('schools.columnMultiBranch')}</Table.Th>
                <Table.Th>{t('schools.columnMultiProgram')}</Table.Th>
                <Table.Th>{t('schools.columnAddress')}</Table.Th>
                <Table.Th>{t('schools.columnLogo')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {schools.map((school) => (
                <Table.Tr key={school.id}>
                  <Table.Td>{school.id}</Table.Td>
                  <Table.Td>
                    <Link to={`/dashboard/schools/${school.id}`}>{school.name}</Link>
                  </Table.Td>
                  <Table.Td>{school.expire_date || '—'}</Table.Td>
                  <Table.Td>{school.multi_branch === 'yes' ? t('schools.yes') : t('schools.no')}</Table.Td>
                  <Table.Td>{school.multi_program === 'yes' ? t('schools.yes') : t('schools.no')}</Table.Td>
                  <Table.Td>{school.address || '—'}</Table.Td>
                  <Table.Td>
                    {school.logo ? (
                      <img
                        src={school.logo}
                        alt={school.name}
                        style={{ width: 40, height: 40, objectFit: 'contain' }}
                      />
                    ) : (
                      '—'
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
              {schools.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={7}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('schools.empty')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>
      <Modal opened={modalOpened} onClose={closeModal} title={t('schools.add')} centered size="md">
        <Form method="post">
          <Stack gap="md">
            <input type="hidden" name="intent" value="create" />
            <TextInput
              label={t('schools.columnName')}
              name="name"
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              required
              autoFocus
            />
            <DateInput
              label={t('schools.expireDateLabel')}
              name="expire_date"
              valueFormat="YYYY-MM-DD"
              value={expireDate}
              onChange={setExpireDate}
              clearable
            />
            <Select
              label={t('schools.multiBranchLabel')}
              name="multi_branch"
              data={[
                { value: 'no', label: t('schools.no') },
                { value: 'yes', label: t('schools.yes') },
              ]}
              value={multiBranch}
              onChange={(value) => {
                if (value && isYesNo(value)) setMultiBranch(value);
              }}
              allowDeselect={false}
            />
            <Select
              label={t('schools.multiProgramLabel')}
              name="multi_program"
              data={[
                { value: 'no', label: t('schools.no') },
                { value: 'yes', label: t('schools.yes') },
              ]}
              value={multiProgram}
              onChange={(value) => {
                if (value && isYesNo(value)) setMultiProgram(value);
              }}
              allowDeselect={false}
            />
            <TextInput
              label={t('schools.addressLabel')}
              name="address"
              value={address}
              onChange={(event) => setAddress(event.currentTarget.value)}
            />
            <TextInput
              label={t('schools.logoLabel')}
              name="logo"
              value={logo}
              onChange={(event) => setLogo(event.currentTarget.value)}
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {t('schools.saveCreate')}
              </Button>
              <Button variant="default" onClick={closeModal} type="button">
                {t('schools.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Stack>
  );
}
