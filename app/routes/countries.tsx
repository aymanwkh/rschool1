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
import { useDisclosure } from '@mantine/hooks';
import { Form, useActionData, useFetcher, useLoaderData, useNavigation } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { db } from '~/db.server';
import { requireUserId } from '~/session.server';
import { notify } from '~/utils/notify';
import { confirmAction } from '~/utils/confirm';
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react';

interface Country {
  id: number;
  name: string;
  phone_code: string;
}

async function loadCountries() {
  return db
    .selectFrom('countries')
    .select(['id', 'name', 'phone_code'])
    .orderBy('id', 'asc')
    .execute();
}

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);
  return loadCountries();
}

export async function action({ request }: ActionFunctionArgs) {
  await requireUserId(request);
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'create') {
    const name = String(formData.get('name') || '').trim();
    const phoneCode = String(formData.get('phone_code') || '').trim();
    if (!name || !phoneCode) {
      return { error: 'countries.errors.required' };
    }
    await db
      .insertInto('countries')
      .values({ name, phone_code: phoneCode })
      .execute();
    return { success: true as const, intent: 'create' as const };
  }

  if (intent === 'update') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'countries.errors.invalidId' };
    }
    const name = String(formData.get('name') || '').trim();
    const phoneCode = String(formData.get('phone_code') || '').trim();
    if (!name || !phoneCode) {
      return { error: 'countries.errors.required' };
    }
    await db
      .updateTable('countries')
      .set({ name, phone_code: phoneCode })
      .where('id', '=', id)
      .execute();
    return { success: true as const, intent: 'update' as const };
  }

  if (intent === 'delete') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'countries.errors.invalidId' };
    }
    await db.deleteFrom('countries').where('id', '=', id).execute();
    return { success: true as const, intent: 'delete' as const };
  }

  return { error: 'countries.errors.unknownIntent' };
}

export default function CountriesPage() {
  const { t } = useTranslation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const deleteFetcher = useFetcher();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [name, setName] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const isSaving = navigation.state === 'submitting';

  useEffect(() => {
    if (actionData && 'success' in actionData && actionData.success) {
      closeModal();
      const message =
        actionData.intent === 'create'
          ? t('countries.notify.create')
          : t('countries.notify.update');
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
    notify.success(t('countries.notify.delete'));
  }, [deleteFetcher.data]);

  function startCreate() {
    setModalMode('create');
    setSelectedCountry(null);
    setName('');
    setPhoneCode('');
    openModal();
  }

  function startEdit(country: Country) {
    setModalMode('edit');
    setSelectedCountry(country);
    setName(country.name);
    setPhoneCode(country.phone_code);
    openModal();
  }

  async function startDelete(country: Country) {
    if (await confirmAction(t('countries.confirm.title'), t('countries.confirm.message'))) {
      deleteFetcher.submit(
        { intent: 'delete', id: String(country.id) },
        { method: 'post' },
      );
    }
  }

  function handleClose() {
    closeModal();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (!name.trim() || !phoneCode.trim()) {
      event.preventDefault();
    }
  }

  const countries = loaderData as Country[];

  return (
    <Stack gap="lg" py="sm">
      <Group justify="space-between" align="flex-end" wrap="wrap" gap="md">
        <Box>
          <Text size="sm" c="dimmed" mb={4}>{t('countries.title')}</Text>
        </Box>
        <Button leftSection={<IconPlus size={17} />} onClick={startCreate}>
          {t('countries.addCountry')}
        </Button>
      </Group>

      <Paper withBorder radius="sm" p={0}>
        <ScrollArea>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('countries.columnName')}</Table.Th>
                <Table.Th>{t('countries.columnPhone')}</Table.Th>
                <Table.Th w={100}>{t('countries.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {countries.map((country) => (
                <Table.Tr key={country.id}>
                  <Table.Td>{country.name}</Table.Td>
                  <Table.Td>{country.phone_code}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('countries.edit')}>
                        <ActionIcon variant="subtle" color="blue" aria-label={t('countries.edit')} onClick={() => startEdit(country)}>
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('countries.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('countries.delete')}
                          onClick={() => startDelete(country)}
                          loading={deleteFetcher.state !== 'idle' && deleteFetcher.formData?.get('id') === String(country.id)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {countries.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={3}>
                    <Text ta="center" c="dimmed" py="xl">{t('countries.empty')}</Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </ScrollArea>
      </Paper>

      <Modal
        opened={modalOpened}
        onClose={handleClose}
        title={modalMode === 'edit' ? t('countries.editTitle') : t('countries.addCountry')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleSubmit}>
          <Stack gap="md">
            <input type="hidden" name="intent" value={modalMode === 'edit' ? 'update' : 'create'} />
            {modalMode === 'edit' && selectedCountry && <input type="hidden" name="id" value={selectedCountry.id} />}
            <TextInput label={t('countries.nameLabel')} name="name" value={name} onChange={(event) => setName(event.currentTarget.value)} required autoFocus />
            <TextInput label={t('countries.phoneCodeLabel')} name="phone_code" value={phoneCode} onChange={(event) => setPhoneCode(event.currentTarget.value)} required />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>{modalMode === 'edit' ? t('countries.saveEdit') : t('countries.saveCreate')}</Button>
              <Button variant="default" onClick={handleClose} type="button">{t('countries.cancel')}</Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </Stack>
  );
}
