import { useRef, useState, type FormEvent } from 'react';
import {
  ActionIcon,
  Alert,
  Button,
  Group,
  Select,
  Stack,
  Stepper,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { IconAlertCircle, IconPlus, IconTrash } from '@tabler/icons-react';
import {
  Form,
  Link,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { StudentRelationshipType } from '~/db.server';
import { db } from '~/db.server';
import {
  createParentWithStudents,
  loadParentFormOptions,
  readParentFormValues,
  readStudentRegistrationInputs,
  type ParentFormValues,
} from '~/parents.server';
import { getParentBirthDateLimits, isParentBirthDateInAgeRange } from '~/parents.utils';
import { requireRole } from '~/session.server';
import { getCurrentStudyYear } from '~/study-years.server';

interface StudentDraft {
  key: number;
  name: string;
  gender: string | null;
  birth_date: string | null;
  relationship_type: StudentRelationshipType | null;
  class_id: string | null;
}

type StudentInput = Omit<StudentDraft, 'key'>;

const EMPTY_STUDENT: StudentInput = {
  name: '',
  gender: null,
  birth_date: null,
  relationship_type: null,
  class_id: null,
};

type ParentCreateValues = Omit<ParentFormValues, 'status'>;

const EMPTY_PARENT: ParentCreateValues = {
  name: '',
  nationality: '',
  birth_date: '',
  national_id: '',
  mobile_no: '',
  email: '',
  job: '',
  address: '',
  mother_name: '',
  mother_mobile_no: '',
  mother_nationality: '',
  mother_birth_date: '',
};

const STUDENT_RELATIONSHIPS: StudentRelationshipType[] = [
  'son',
  'grand son',
  'brother',
  'aunt',
];

export async function loader({ request }: LoaderFunctionArgs) {
  await requireRole(request, ['system_admin', 'editor']);
  const [countries, classes, currentStudyYear] = await Promise.all([
    loadParentFormOptions(),
    db.selectFrom('classes').select(['id', 'name', 'stage']).orderBy('name').execute(),
    getCurrentStudyYear(),
  ]);
  return { countries, classes, currentStudyYear };
}

export async function action({ request }: ActionFunctionArgs) {
  await requireRole(request, ['system_admin', 'editor']);
  const formData = await request.formData();
  const values = readParentFormValues(formData);
  const studentsResult = readStudentRegistrationInputs(formData);
  if ('error' in studentsResult) {
    return studentsResult;
  }
  const result = await createParentWithStudents(values, studentsResult.students);
  if ('error' in result) {
    return result;
  }
  return redirect('/dashboard/parents');
}

export default function NewParentPage() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { countries, classes, currentStudyYear } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const error = actionData && 'error' in actionData ? actionData.error : undefined;
  const birthDateLimits = getParentBirthDateLimits();
  const [activeStep, setActiveStep] = useState(0);
  const [parent, setParent] = useState<ParentCreateValues>(EMPTY_PARENT);
  const [currentStudent, setCurrentStudent] = useState<StudentInput>(EMPTY_STUDENT);
  const [students, setStudents] = useState<StudentDraft[]>([]);
  const [stepError, setStepError] = useState<string | null>(null);
  const nextStudentKey = useRef(0);

  const countryOptions = countries.map((country) => ({
    value: String(country.id),
    label: country.name,
  }));
  const classOptions = classes.map((classItem) => ({
    value: String(classItem.id),
    label: `${classItem.name} - ${t(`classes.stage.${classItem.stage}`)}`,
  }));
  const relationshipOptions = STUDENT_RELATIONSHIPS.map((value) => ({
    value,
    label: t(`parents.relationship.${value}`),
  }));
  function updateParent<K extends keyof ParentCreateValues>(field: K, value: ParentCreateValues[K]) {
    setParent((previous) => ({ ...previous, [field]: value }));
    setStepError(null);
  }

  function continueFromParentStep() {
    const requiredValues = [
      parent.name,
      parent.nationality,
      parent.national_id,
      parent.mobile_no,
    ];
    if (requiredValues.some((value) => !value.trim())) {
      setStepError('parents.errors.required');
      return;
    }
    if (parent.birth_date && !isParentBirthDateInAgeRange(parent.birth_date)) {
      setStepError('parents.errors.age');
      return;
    }
    setStepError(null);
    setActiveStep(1);
  }

  function isStudentValid(student: StudentInput) {
    return (
      Boolean(student.name.trim()) &&
      (student.gender === 'male' || student.gender === 'female') &&
      Boolean(student.birth_date) &&
      Boolean(student.relationship_type) &&
      Boolean(student.class_id)
    );
  }

  function updateStudent(values: Partial<StudentInput>) {
    setCurrentStudent((previous) => ({ ...previous, ...values }));
    setStepError(null);
  }

  function addStudent() {
    if (!isStudentValid(currentStudent)) {
      setStepError('parents.errors.invalidStudents');
      return;
    }
    setStudents((previous) => [
      ...previous,
      { key: nextStudentKey.current++, ...currentStudent, name: currentStudent.name.trim() },
    ]);
    setCurrentStudent(EMPTY_STUDENT);
    setStepError(null);
  }

  function removeStudent(key: number) {
    setStudents((previous) => previous.filter((student) => student.key !== key));
    setStepError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (activeStep !== 1) {
      event.preventDefault();
      return;
    }
    if (!currentStudyYear) {
      event.preventDefault();
      setStepError('parents.errors.noCurrentStudyYear');
      return;
    }
    if (students.length === 0) {
      event.preventDefault();
      setStepError('parents.errors.studentRequired');
      return;
    }
    setStepError(null);
  }

  return (
    <Stack gap="lg" py="sm" maw={900}>
      <Group justify="space-between" align="center">
        <Title order={2}>{t('parents.createTitle')}</Title>
        <Button component={Link} to="/dashboard/parents" variant="default">
          {t('parents.cancel')}
        </Button>
      </Group>
      {(error || (stepError && activeStep !== 1)) && (
        <Alert color="red" icon={<IconAlertCircle size={18} />}>
          {t(error || stepError || '')}
        </Alert>
      )}
      <Form method="post" onSubmit={handleSubmit}>
        {Object.entries(parent).map(([field, value]) => (
          <input key={field} type="hidden" name={field} value={value} />
        ))}
        <input
          type="hidden"
          name="students"
          value={JSON.stringify(
            students.map(({ key: _key, ...student }) => ({
              ...student,
              birth_date: student.birth_date ?? '',
              class_id: student.class_id ?? '',
            })),
          )}
        />
        <Stepper
          active={activeStep}
          allowNextStepsSelect={false}
          onStepClick={(step) => {
            if (step < activeStep) {
              setStepError(null);
              setActiveStep(step);
            }
          }}
        >
          <Stepper.Step label={t('parents.steps.parent')} description={t('parents.steps.required')}>
            <Stack gap="md" mt="md">
              <TextInput
                label={t('parents.name')}
                value={parent.name}
                onChange={(event) => updateParent('name', event.currentTarget.value)}
                required
              />
              <Select
                label={t('parents.nationality')}
                placeholder={t('parents.nationalityPlaceholder')}
                data={countryOptions}
                value={parent.nationality || null}
                onChange={(value) => updateParent('nationality', value ?? '')}
                searchable
                required
              />
              <DateInput
                label={t('parents.birthDate')}
                valueFormat="YYYY-MM-DD"
                value={parent.birth_date || null}
                onChange={(value) => updateParent('birth_date', value ?? '')}
                minDate={birthDateLimits.minDate}
                maxDate={birthDateLimits.maxDate}
                clearable
              />
              <TextInput
                label={t('parents.nationalId')}
                value={parent.national_id}
                onChange={(event) => updateParent('national_id', event.currentTarget.value)}
                required
              />
              <TextInput
                label={t('parents.mobile')}
                type="tel"
                value={parent.mobile_no}
                onChange={(event) => updateParent('mobile_no', event.currentTarget.value)}
                required
              />
              <TextInput
                label={t('parents.email')}
                type="email"
                value={parent.email}
                onChange={(event) => updateParent('email', event.currentTarget.value)}
              />
              <TextInput
                label={t('parents.job')}
                value={parent.job}
                onChange={(event) => updateParent('job', event.currentTarget.value)}
              />
              <TextInput
                label={t('parents.address')}
                value={parent.address}
                onChange={(event) => updateParent('address', event.currentTarget.value)}
              />
              <Group justify="flex-end">
                <Button type="button" onClick={continueFromParentStep}>
                  {t('parents.next')}
                </Button>
              </Group>
            </Stack>
          </Stepper.Step>

          <Stepper.Step label={t('parents.steps.students')} description={t('parents.steps.required')}>
            <Stack gap="md" mt="md">
              <Text>
                {currentStudyYear
                  ? t('parents.currentStudyYear', { name: currentStudyYear.name })
                  : t('parents.errors.noCurrentStudyYear')}
              </Text>
              {classes.length === 0 && (
                <Alert color="yellow">{t('parents.errors.noClasses')}</Alert>
              )}
              <Title order={4}>{t('parents.addStudent')}</Title>
              {stepError && (
                <Alert color="red" icon={<IconAlertCircle size={18} />}>
                  {t(stepError)}
                </Alert>
              )}
              <TextInput
                label={t('students.name')}
                value={currentStudent.name}
                onChange={(event) => updateStudent({ name: event.currentTarget.value })}
              />
              <Group grow>
                <Select
                  label={t('students.gender')}
                  data={[
                    { value: 'male', label: t('students.gender.male') },
                    { value: 'female', label: t('students.gender.female') },
                  ]}
                  value={currentStudent.gender}
                  onChange={(value) => updateStudent({ gender: value })}
                />
                <DateInput
                  label={t('students.birthDate')}
                  valueFormat="YYYY-MM-DD"
                  value={currentStudent.birth_date}
                  onChange={(value) => updateStudent({ birth_date: value })}
                  clearable
                />
              </Group>
              <Group grow>
                <Select
                  label={t('students.relationship')}
                  data={relationshipOptions}
                  value={currentStudent.relationship_type}
                  onChange={(value) =>
                    updateStudent({ relationship_type: value as StudentRelationshipType | null })
                  }
                />
                <Select
                  label={t('students.class')}
                  data={classOptions}
                  value={currentStudent.class_id}
                  onChange={(value) => updateStudent({ class_id: value })}
                  searchable
                />
              </Group>
              <Group justify="flex-end">
                <Button leftSection={<IconPlus size={16} />} onClick={addStudent} type="button">
                  {t('parents.addStudent')}
                </Button>
              </Group>

              <Title order={4}>{t('parents.studentsTitle')}</Title>
              {students.length === 0 ? (
                <Text c="dimmed">{t('parents.noStudents')}</Text>
              ) : (
                <Table verticalSpacing="sm" horizontalSpacing="md" withTableBorder>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>{t('students.name')}</Table.Th>
                      <Table.Th>{t('students.gender')}</Table.Th>
                      <Table.Th>{t('students.class')}</Table.Th>
                      <Table.Th />
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {students.map((student) => (
                      <Table.Tr key={student.key}>
                        <Table.Td>{student.name}</Table.Td>
                        <Table.Td>
                          {student.gender ? t(`students.gender.${student.gender}`) : ''}
                        </Table.Td>
                        <Table.Td>
                          {classes.find((classItem) => String(classItem.id) === student.class_id)
                            ?.name ?? ''}
                        </Table.Td>
                        <Table.Td ta="right">
                          <Tooltip label={t('parents.removeStudent')}>
                            <ActionIcon
                              type="button"
                              variant="subtle"
                              color="red"
                              aria-label={t('parents.removeStudent')}
                              onClick={() => removeStudent(student.key)}
                            >
                              <IconTrash size={17} />
                            </ActionIcon>
                          </Tooltip>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              )}
              <Group justify="space-between">
                <Button type="button" variant="default" onClick={() => setActiveStep(0)}>
                  {t('parents.previous')}
                </Button>
                <Button type="submit" loading={navigation.state === 'submitting'}>
                  {t('parents.finishRegistration')}
                </Button>
              </Group>
            </Stack>
          </Stepper.Step>
        </Stepper>
      </Form>
    </Stack>
  );
}
