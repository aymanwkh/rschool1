import { redirect, useActionData, useLoaderData } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ParentForm } from '~/components/ParentForm';
import {
  createParentWithStudents,
  loadParentFormOptions,
  readParentFormValues,
  readStudentRegistrationInputs,
  saveParent,
  type ParentFormValues,
} from '~/parents.server';
import { db } from '~/db.server';
import { requireUserId } from '~/session.server';
import { getCurrentStudyYear } from '~/study-years.server';

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireUserId(request);
  if (!params.parentId) {
    const [countries, classes, currentStudyYear] = await Promise.all([
      loadParentFormOptions(),
      db.selectFrom('classes').select(['id', 'name', 'stage']).orderBy('name').execute(),
      getCurrentStudyYear(),
    ]);
    return { mode: 'create' as const, countries, classes, currentStudyYear };
  }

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
    birth_date: parent.birth_date,
    national_id: parent.national_id,
    mobile_no: parent.mobile_no,
    job: parent.job,
    address: parent.address,
    status: parent.status,
    mother_name: parent.mother_name ?? '',
    mother_mobile_no: parent.mother_mobile_no ?? '',
    mother_nationality:
      parent.mother_nationality === null ? '' : String(parent.mother_nationality),
    mother_birth_date: parent.mother_birth_date ?? '',
  };
  return { mode: 'edit' as const, parentId, countries, initialValues };
}

export async function action({ request, params }: ActionFunctionArgs) {
  await requireUserId(request);
  const formData = await request.formData();
  if (!params.parentId) {
    const values = readParentFormValues(formData);
    const studentsResult = readStudentRegistrationInputs(formData);
    if ('error' in studentsResult) {
      return studentsResult;
    }
    const result = await createParentWithStudents(values, studentsResult.students);
    if ('error' in result) {
      return result;
    }
    return redirect(`/dashboard/parents/${result.parentId}`);
  }

  const parentId = Number(params.parentId);
  if (!Number.isInteger(parentId) || parentId <= 0) {
    return { error: 'parents.errors.invalidId' as const };
  }
  const values = readParentFormValues(formData);
  const result = await saveParent(values, parentId);
  if ('error' in result) {
    return result;
  }
  return redirect(`/dashboard/parents/${result.parentId}`);
}

export default function ParentFormPage() {
  const { t } = useTranslation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const error = actionData && 'error' in actionData ? actionData.error : undefined;

  if (loaderData.mode === 'create') {
    return (
      <ParentForm
        mode="create"
        title={t('parents.createTitle')}
        countries={loaderData.countries}
        classes={loaderData.classes}
        currentStudyYear={loaderData.currentStudyYear ?? null}
        error={error}
      />
    );
  }

  return (
    <ParentForm
      mode="edit"
      title={t('parents.editTitle')}
      countries={loaderData.countries}
      error={error}
      initialValues={actionData && 'values' in actionData ? actionData.values : loaderData.initialValues}
    />
  );
}
