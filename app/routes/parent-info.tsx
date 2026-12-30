import { Badge, Button, DataList, Group, Paper, Stack, Table, Text, Title } from '@mantine/core';
import { Link, useLoaderData } from 'react-router';
import type { LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { db } from '~/db.server';
import { requireRole } from '~/session.server';

export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireRole(request, ['system_admin', 'editor', 'viewer']);
  const parentId = Number(params.parentId);
  if (!Number.isInteger(parentId) || parentId <= 0) {
    throw new Response('Not Found', { status: 404 });
  }

  const parent = await db
    .selectFrom('parents as p')
    .innerJoin('countries as c', 'c.id', 'p.nationality')
    .leftJoin('countries as mc', 'mc.id', 'p.mother_nationality')
    .select([
      'p.id',
      'p.name',
      'c.name as nationality',
      'p.birth_date',
      'p.national_id',
      'p.mobile_no',
      'p.email',
      'p.job',
      'p.address',
      'p.status',
      'p.mother_name',
      'p.mother_mobile_no',
      'mc.name as mother_nationality',
      'p.mother_birth_date',
    ])
    .where('p.id', '=', parentId)
    .executeTakeFirst();

  if (!parent) {
    throw new Response('Not Found', { status: 404 });
  }

  const studentRows = await db
    .selectFrom('students as s')
    .select(['s.id', 's.name'])
    .where('s.parent_id', '=', parentId)
    .orderBy('s.id', 'asc')
    .execute();

  const latestRegistrations = studentRows.length
    ? await db
        .selectFrom('registration as r')
        .innerJoin('study_years as sy', 'sy.id', 'r.study_year')
        .innerJoin('classes as c', 'c.id', 'r.class_id')
        .select([
          'r.student_id',
          'sy.name as study_year_name',
          'c.name as class_name',
        ])
        .where('r.student_id', 'in', studentRows.map((student) => student.id))
        .orderBy('sy.year_no', 'desc')
        .orderBy('r.id', 'desc')
        .execute()
    : [];

  const latestByStudent = new Map<number, { study_year: string; class_name: string }>();
  for (const registration of latestRegistrations) {
    if (!latestByStudent.has(registration.student_id)) {
      latestByStudent.set(registration.student_id, {
        study_year: registration.study_year_name,
        class_name: registration.class_name,
      });
    }
  }

  const students = studentRows.map((student) => ({
    id: student.id,
    name: student.name,
    study_year: latestByStudent.get(student.id)?.study_year ?? '-',
    class_name: latestByStudent.get(student.id)?.class_name ?? '-',
  }));

  return { parent, students, canEdit: user.role !== 'viewer' };
}

export default function ParentPage() {
  const { t } = useTranslation();
  const { parent, students, canEdit } = useLoaderData<typeof loader>();
  const parentFields = [
    ['parents.name', parent.name],
    ['parents.nationality', parent.nationality],
    ['parents.birthDate', parent.birth_date || '-'],
    ['parents.nationalId', parent.national_id],
    ['parents.mobile', parent.mobile_no],
    ['parents.email', parent.email || '-'],
    ['parents.job', parent.job || '-'],
    ['parents.address', parent.address || '-'],
  ];
  const motherFields = [
    ['parents.motherName', parent.mother_name || '-'],
    ['parents.motherMobile', parent.mother_mobile_no || '-'],
    ['parents.motherNationality', parent.mother_nationality || '-'],
    ['parents.motherBirthDate', parent.mother_birth_date || '-'],
  ];

  return (
    <Stack gap="lg" py="sm">
      <Group justify="space-between" align="center">
        <Title order={2}>{t('parents.detailTitle')}</Title>
        <Group>
          {canEdit && (
            <Button
              component={Link}
              to={`/dashboard/parents/${parent.id}/edit`}
              variant="light"
            >
              {t('parents.edit')}
            </Button>
          )}
          <Button component={Link} to="/dashboard/parents" variant="default">
            {t('parents.backToList')}
          </Button>
        </Group>
      </Group>

      <Paper withBorder p="lg" radius="sm">
        <Stack gap="md">
          <Title order={4}>{t('parents.steps.parent')}</Title>
          <DataList withDivider>
            {parentFields.map(([label, value]) => (
              <DataList.Item key={label}>
                <DataList.ItemLabel>{t(label)}</DataList.ItemLabel>
                <DataList.ItemValue>{value}</DataList.ItemValue>
              </DataList.Item>
            ))}
            <DataList.Item>
              <DataList.ItemLabel>{t('parents.status')}</DataList.ItemLabel>
              <DataList.ItemValue>
                <Badge>{t(`parents.status.${parent.status}`)}</Badge>
              </DataList.ItemValue>
            </DataList.Item>
          </DataList>
        </Stack>
      </Paper>

      <Paper withBorder p="lg" radius="sm">
        <Stack gap="md">
          <Title order={4}>{t('parents.motherDetails')}</Title>
          <DataList withDivider>
            {motherFields.map(([label, value]) => (
              <DataList.Item key={label}>
                <DataList.ItemLabel>{t(label)}</DataList.ItemLabel>
                <DataList.ItemValue>{value}</DataList.ItemValue>
              </DataList.Item>
            ))}
          </DataList>
        </Stack>
      </Paper>

      <Paper withBorder p="lg" radius="sm">
        <Stack gap="md">
          <Title order={4}>{t('parents.studentsTitle')}</Title>
          <Table verticalSpacing="sm" horizontalSpacing="md" withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('students.name')}</Table.Th>
                <Table.Th>{t('parents.lastStudyYear')}</Table.Th>
                <Table.Th>{t('students.class')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {students.map((student) => (
                <Table.Tr key={student.id}>
                  <Table.Td>{student.name}</Table.Td>
                  <Table.Td>{student.study_year}</Table.Td>
                  <Table.Td>{student.class_name}</Table.Td>
                </Table.Tr>
              ))}
              {students.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={3}>
                    <Text ta="center" c="dimmed" py="xl">{t('parents.noStudents')}</Text>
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
