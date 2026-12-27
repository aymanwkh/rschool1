import { Badge, Button, DataList, Group, Paper, Stack, Title } from '@mantine/core';
import { Link, useLoaderData } from 'react-router';
import type { LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { db } from '~/db.server';
import { requireUserId } from '~/session.server';

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireUserId(request);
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
  return { parent };
}

export default function ParentPage() {
  const { t } = useTranslation();
  const { parent } = useLoaderData<typeof loader>();
  const fields = [
    ['parents.name', parent.name],
    ['parents.nationality', parent.nationality],
    ['parents.birthDate', parent.birth_date],
    ['parents.nationalId', parent.national_id],
    ['parents.mobile', parent.mobile_no],
    ['parents.job', parent.job],
    ['parents.address', parent.address],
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
          <Button
            component={Link}
            to={`/dashboard/parents/${parent.id}/edit`}
            variant="light"
          >
            {t('parents.edit')}
          </Button>
          <Button component={Link} to="/dashboard/parents" variant="default">
            {t('parents.backToList')}
          </Button>
        </Group>
      </Group>
      <Paper withBorder p="lg" radius="sm">
        <DataList withDivider>
          {fields.map(([label, value]) => (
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
      </Paper>
    </Stack>
  );
}
