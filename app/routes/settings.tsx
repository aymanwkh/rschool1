import { useEffect, useState } from 'react';
import { ActionIcon, Button, Group, Modal, Paper, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { Form, Link, useActionData, useLoaderData, useNavigation } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconPlus } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireUserId } from '~/session.server';
import { notify } from '~/utils/notify';

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);
  const settings = await db
    .selectFrom('settings')
    .select(['id', 'name'])
    .orderBy('id', 'asc')
    .execute();
  return { settings };
}

export async function action({ request }: ActionFunctionArgs) {
  await requireUserId(request);
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');
  if (intent !== 'create') {
    return { error: 'settings.errors.unknownIntent' };
  }

  const name = String(formData.get('name') || '').trim();
  if (!name) {
    return { error: 'settings.errors.required' };
  }
  await db.insertInto('settings').values({ name }).execute();
  return { success: true as const };
}

export default function SettingsPage() {
  const { t } = useTranslation();
  const { settings } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [name, setName] = useState('');
  const isSaving = navigation.state === 'submitting';

  useEffect(() => {
    if (actionData && 'success' in actionData && actionData.success) {
      closeModal();
      setName('');
      notify.success(t('settings.notify.create'));
    }
  }, [actionData, closeModal, t]);

  useEffect(() => {
    if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData, t]);

  function startCreate() {
    setName('');
    openModal();
  }

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('settings.title')}</Title>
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
                <Table.Th w={120}>{t('settings.columnId')}</Table.Th>
                <Table.Th>{t('settings.columnName')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {settings.map((setting) => (
                <Table.Tr key={setting.id}>
                  <Table.Td>{setting.id}</Table.Td>
                  <Table.Td>
                    <Link to={`/dashboard/settings/${setting.id}`}>{setting.name}</Link>
                  </Table.Td>
                </Table.Tr>
              ))}
              {settings.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={2}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('settings.empty')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>
      <Modal opened={modalOpened} onClose={closeModal} title={t('settings.add')} centered size="md">
        <Form method="post">
          <Stack gap="md">
            <input type="hidden" name="intent" value="create" />
            <TextInput
              label={t('settings.columnName')}
              name="name"
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              required
              autoFocus
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {t('settings.saveCreate')}
              </Button>
              <Button variant="default" onClick={closeModal} type="button">
                {t('settings.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Stack>
  );
}
