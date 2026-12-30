import { Alert, Button, Group, Select, Stack, TextInput, Title } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { IconAlertCircle } from '@tabler/icons-react';
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { db } from '~/db.server';
import { requireRole } from '~/session.server';
import { isValidDate } from '~/utils/dates';

type YesNo = 'yes' | 'no';

interface SchoolValues {
  name: string;
  admin_email: string | null;
  expire_date: string | null;
  multi_branch: YesNo;
  multi_program: YesNo;
  address: string | null;
  logo: string | null;
}

function isYesNo(value: string): value is YesNo {
  return value === 'yes' || value === 'no';
}

function readSchoolValues(formData: FormData) {
  const name = String(formData.get('name') || '').trim();
  if (!name) {
    return { error: 'schools.errors.required' } as const;
  }

  const adminEmail = String(formData.get('admin_email') || '').trim();
  if (adminEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    return { error: 'schools.errors.invalidAdminEmail' } as const;
  }

  const expireDate = String(formData.get('expire_date') || '').trim();
  if (expireDate && !isValidDate(expireDate)) {
    return { error: 'schools.errors.invalidDate' } as const;
  }

  const multiBranch = String(formData.get('multi_branch') || 'no').trim() || 'no';
  if (!isYesNo(multiBranch)) {
    return { error: 'schools.errors.invalidFlag' } as const;
  }

  const multiProgram = String(formData.get('multi_program') || 'no').trim() || 'no';
  if (!isYesNo(multiProgram)) {
    return { error: 'schools.errors.invalidFlag' } as const;
  }

  const address = String(formData.get('address') || '').trim();
  const logo = String(formData.get('logo') || '').trim();

  return {
    values: {
      name,
      admin_email: adminEmail || null,
      expire_date: expireDate || null,
      multi_branch: multiBranch,
      multi_program: multiProgram,
      address: address || null,
      logo: logo || null,
    } satisfies SchoolValues,
  };
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireRole(request, ['system_admin']);
  if (!params.schoolId) {
    return { school: null };
  }
  const schoolId = Number(params.schoolId);
  if (!Number.isSafeInteger(schoolId) || schoolId <= 0) {
    throw new Response('Not Found', { status: 404 });
  }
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
  return { school };
}

export async function action({ request, params }: ActionFunctionArgs) {
  await requireRole(request, ['system_admin']);
  const formData = await request.formData();
  const result = readSchoolValues(formData);
  if ('error' in result) {
    return result;
  }

  if (!params.schoolId) {
    const school = await db
      .insertInto('schools')
      .values(result.values)
      .returning('id')
      .executeTakeFirstOrThrow();
    return redirect(`/dashboard/schools/${school.id}`);
  }

  const schoolId = Number(params.schoolId);
  if (!Number.isSafeInteger(schoolId) || schoolId <= 0) {
    throw new Response('Not Found', { status: 404 });
  }
  const existing = await db
    .selectFrom('schools')
    .select('id')
    .where('id', '=', schoolId)
    .executeTakeFirst();
  if (!existing) {
    throw new Response('Not Found', { status: 404 });
  }
  await db.updateTable('schools').set(result.values).where('id', '=', schoolId).execute();
  return redirect(`/dashboard/schools/${schoolId}`);
}

export default function SchoolFormPage() {
  const { t } = useTranslation();
  const { school } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const error = actionData && 'error' in actionData ? actionData.error : undefined;
  const isSaving = navigation.state === 'submitting';
  const cancelTo = school ? `/dashboard/schools/${school.id}` : '/dashboard/schools';

  return (
    <Stack gap="lg" py="sm" maw={760}>
      <Group justify="space-between" align="center">
        <Title order={2}>{t(school ? 'schools.edit' : 'schools.add')}</Title>
        <Button component={Link} to={cancelTo} variant="default">
          {t('schools.cancel')}
        </Button>
      </Group>
      {error && (
        <Alert color="red" icon={<IconAlertCircle size={18} />}>
          {t(error)}
        </Alert>
      )}
      <Form method="post">
        <Stack gap="md">
          <TextInput
            label={t('schools.columnName')}
            name="name"
            defaultValue={school?.name ?? ''}
            required
            autoFocus
          />
          <TextInput
            label={t('schools.adminEmailLabel')}
            name="admin_email"
            type="email"
            defaultValue={school?.admin_email ?? ''}
          />
          <DateInput
            label={t('schools.expireDateLabel')}
            name="expire_date"
            valueFormat="YYYY-MM-DD"
            defaultValue={school?.expire_date ?? null}
            clearable
          />
          <Select
            label={t('schools.multiBranchLabel')}
            name="multi_branch"
            data={[
              { value: 'no', label: t('schools.no') },
              { value: 'yes', label: t('schools.yes') },
            ]}
            defaultValue={school?.multi_branch ?? 'no'}
            allowDeselect={false}
          />
          <Select
            label={t('schools.multiProgramLabel')}
            name="multi_program"
            data={[
              { value: 'no', label: t('schools.no') },
              { value: 'yes', label: t('schools.yes') },
            ]}
            defaultValue={school?.multi_program ?? 'no'}
            allowDeselect={false}
          />
          <TextInput
            label={t('schools.addressLabel')}
            name="address"
            defaultValue={school?.address ?? ''}
          />
          <TextInput
            label={t('schools.logoLabel')}
            name="logo"
            defaultValue={school?.logo ?? ''}
          />
          <Group justify="flex-start" mt="sm">
            <Button type="submit" loading={isSaving}>
              {t(school ? 'schools.saveEdit' : 'schools.saveCreate')}
            </Button>
          </Group>
        </Stack>
      </Form>
    </Stack>
  );
}
