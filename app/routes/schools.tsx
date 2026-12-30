import {
  ActionIcon,
  Group,
  Paper,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { Link, useLoaderData } from 'react-router';
import type { LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconPlus } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireRole } from '~/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  await requireRole(request, ['system_admin']);
  const schools = await db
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
    .orderBy('id', 'asc')
    .execute();
  return { schools };
}

export default function SchoolsPage() {
  const { t } = useTranslation();
  const { schools } = useLoaderData<typeof loader>();

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('schools.title')}</Title>
      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="flex-end">
            <ActionIcon
              component={Link}
              to="/dashboard/schools/form"
              size={42}
              variant="light"
              aria-label={t('schools.add')}
            >
              <IconPlus size={20} />
            </ActionIcon>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={120}>{t('schools.columnId')}</Table.Th>
                <Table.Th>{t('schools.columnName')}</Table.Th>
                <Table.Th>{t('schools.adminEmailLabel')}</Table.Th>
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
                  <Table.Td>{school.admin_email || '—'}</Table.Td>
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
                  <Table.Td colSpan={8}>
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
    </Stack>
  );
}
