import { Alert, Button, Group, Select, Stack, TextInput, Title } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { IconAlertCircle } from '@tabler/icons-react';
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { db } from '~/db.server';
import {
  loadParentFormOptions,
  readParentFormValues,
  saveParent,
  type ParentFormValues,
} from '~/parents.server';
import { getParentBirthDateLimits } from '~/parents.utils';
import { requireRole } from '~/session.server';

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireRole(request, ['system_admin', 'editor']);
  const parentId = Number(params.parentId);
  if (!Number.isInteger(parentId) || parentId <= 0) {
    throw new Response('Not Found', { status: 404 });
  }
  const [parent, countries] = await Promise.all([
    db
      .selectFrom('parents')
      .selectAll()
      .where('id', '=', parentId)
      .executeTakeFirst(),
    loadParentFormOptions(),
  ]);
  if (!parent) {
    throw new Response('Not Found', { status: 404 });
  }

  const initialValues: ParentFormValues = {
    name: parent.name,
    nationality: String(parent.nationality),
    birth_date: parent.birth_date ?? '',
    national_id: parent.national_id,
    mobile_no: parent.mobile_no,
    email: parent.email ?? '',
    job: parent.job ?? '',
    address: parent.address ?? '',
    status: parent.status,
    mother_name: parent.mother_name ?? '',
    mother_mobile_no: parent.mother_mobile_no ?? '',
    mother_nationality:
      parent.mother_nationality === null ? '' : String(parent.mother_nationality),
    mother_birth_date: parent.mother_birth_date ?? '',
  };
  return { parentId, countries, initialValues };
}

const EMPTY_PARENT: ParentFormValues = {
  name: '',
  nationality: '',
  birth_date: '',
  national_id: '',
  mobile_no: '',
  email: '',
  job: '',
  address: '',
  status: 'active',
  mother_name: '',
  mother_mobile_no: '',
  mother_nationality: '',
  mother_birth_date: '',
};

export async function action({ request, params }: ActionFunctionArgs) {
  await requireRole(request, ['system_admin', 'editor']);
  const parentId = Number(params.parentId);
  if (!Number.isInteger(parentId) || parentId <= 0) {
    return { error: 'parents.errors.invalidId' as const };
  }
  const formData = await request.formData();
  const values = readParentFormValues(formData);
  const result = await saveParent(values, parentId);
  if ('error' in result) {
    return result;
  }
  return redirect(`/dashboard/parents/${result.parentId}`);
}

export default function EditParentPage() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { countries, initialValues } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const error = actionData && 'error' in actionData ? actionData.error : undefined;
  const values =
    (actionData && 'values' in actionData ? actionData.values : initialValues) ?? EMPTY_PARENT;
  const birthDateLimits = getParentBirthDateLimits();
  const countryOptions = countries.map((country) => ({
    value: String(country.id),
    label: country.name,
  }));
  const statusOptions = [
    { value: 'active', label: t('parents.status.active') },
    { value: 'suspended', label: t('parents.status.suspended') },
  ];

  return (
    <Stack gap="lg" py="sm" maw={760}>
      <Group justify="space-between" align="center">
        <Title order={2}>{t('parents.editTitle')}</Title>
        <Button component={Link} to="/dashboard/parents" variant="default">
          {t('parents.cancel')}
        </Button>
      </Group>
      {error && (
        <Alert color="red" icon={<IconAlertCircle size={18} />}>
          {t(error)}
        </Alert>
      )}
      <Form method="post">
        <Stack gap="md">
          <TextInput label={t('parents.name')} name="name" defaultValue={values.name} required />
          <Select
            label={t('parents.nationality')}
            placeholder={t('parents.nationalityPlaceholder')}
            name="nationality"
            data={countryOptions}
            defaultValue={values.nationality || null}
            required
            searchable
          />
          <DateInput
            label={t('parents.birthDate')}
            name="birth_date"
            clearable
            valueFormat="YYYY-MM-DD"
            defaultValue={values.birth_date || null}
            minDate={birthDateLimits.minDate}
            maxDate={birthDateLimits.maxDate}
          />
          <TextInput
            label={t('parents.nationalId')}
            name="national_id"
            defaultValue={values.national_id}
            required
          />
          <TextInput
            label={t('parents.mobile')}
            name="mobile_no"
            type="tel"
            defaultValue={values.mobile_no}
            required
          />
          <TextInput
            label={t('parents.email')}
            name="email"
            type="email"
            defaultValue={values.email}
          />
          <TextInput label={t('parents.job')} name="job" defaultValue={values.job} />
          <TextInput
            label={t('parents.address')}
            name="address"
            defaultValue={values.address}
          />
          <Title order={4}>{t('parents.motherDetails')}</Title>
          <TextInput
            label={t('parents.motherName')}
            name="mother_name"
            defaultValue={values.mother_name}
          />
          <TextInput
            label={t('parents.motherMobile')}
            name="mother_mobile_no"
            type="tel"
            defaultValue={values.mother_mobile_no}
          />
          <Select
            label={t('parents.motherNationality')}
            placeholder={t('parents.nationalityPlaceholder')}
            name="mother_nationality"
            data={countryOptions}
            defaultValue={values.mother_nationality || null}
            searchable
            clearable
          />
          <DateInput
            label={t('parents.motherBirthDate')}
            name="mother_birth_date"
            valueFormat="YYYY-MM-DD"
            defaultValue={values.mother_birth_date || null}
            clearable
          />
          <Select
            label={t('parents.status')}
            name="status"
            data={statusOptions}
            defaultValue={values.status}
            required
          />
          <Group>
            <Button type="submit" loading={navigation.state === 'submitting'}>
              {t('parents.save')}
            </Button>
            <Button component={Link} to="/dashboard/parents" variant="default">
              {t('parents.cancel')}
            </Button>
          </Group>
        </Stack>
      </Form>
    </Stack>
  );
}
