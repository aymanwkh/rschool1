import { Paper, Stack, Table, Text, Title } from '@mantine/core';
import { Link, useLoaderData } from 'react-router';
import type { LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { db } from '~/db.server';
import { requireUserId } from '~/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUserId(request);
  const settings = await db
    .selectFrom('settings')
    .select(['id', 'name'])
    .orderBy('id', 'asc')
    .execute();
  return { settings };
}

export default function SettingsPage() {
  const { t } = useTranslation();
  const { settings } = useLoaderData<typeof loader>();

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('settings.title')}</Title>
      <Paper withBorder radius="sm" p={0}>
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
      </Paper>
    </Stack>
  );
}
