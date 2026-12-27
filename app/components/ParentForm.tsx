import { useRef, useState, type FormEvent } from 'react';
import {
  ActionIcon,
  Alert,
  Button,
  Card,
  Group,
  Select,
  Stack,
  Stepper,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { IconAlertCircle, IconPlus, IconTrash } from '@tabler/icons-react';
import { Form, Link, useNavigation } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { StudentRelationshipType } from '~/db.server';
import type { ParentFormValues } from '~/parents.server';
import { getParentBirthDateLimits, isParentBirthDateInAgeRange } from '~/parents.utils';

interface SharedParentFormProps {
  title: string;
  countries: { id: number; name: string }[];
  error?: string;
}

type ParentFormProps =
  | (SharedParentFormProps & {
      mode: 'create';
      classes: { id: number; name: string; stage: string }[];
      currentStudyYear: { id: number; year_no: number; name: string } | null;
    })
  | (SharedParentFormProps & {
      mode: 'edit';
      initialValues?: ParentFormValues;
    });

interface StudentDraft {
  key: number;
  name: string;
  gender: string | null;
  birth_date: string | null;
  relationship_type: StudentRelationshipType | null;
  class_id: string | null;
}

const EMPTY_PARENT: ParentFormValues = {
  name: '',
  nationality: '',
  birth_date: '',
  national_id: '',
  mobile_no: '',
  job: '',
  address: '',
  status: 'active',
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

export function ParentForm(props: ParentFormProps) {
  if (props.mode === 'create') {
    return <CreateParentSteps {...props} />;
  }

  return <EditParentForm {...props} />;
}

function CreateParentSteps({
  title,
  countries,
  classes,
  currentStudyYear,
  error,
}: SharedParentFormProps & {
  classes: { id: number; name: string; stage: string }[];
  currentStudyYear: { id: number; year_no: number; name: string } | null;
}) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const birthDateLimits = getParentBirthDateLimits();
  const [activeStep, setActiveStep] = useState(0);
  const [parent, setParent] = useState(EMPTY_PARENT);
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
  const statusOptions = [
    { value: 'active', label: t('parents.status.active') },
    { value: 'suspended', label: t('parents.status.suspended') },
  ];

  function updateParent<K extends keyof ParentFormValues>(field: K, value: ParentFormValues[K]) {
    setParent((previous) => ({ ...previous, [field]: value }));
    setStepError(null);
  }

  function continueFromParentStep() {
    const requiredValues = [
      parent.name,
      parent.nationality,
      parent.birth_date,
      parent.national_id,
      parent.mobile_no,
      parent.job,
      parent.address,
      parent.status,
    ];
    if (requiredValues.some((value) => !value.trim())) {
      setStepError('parents.errors.required');
      return;
    }
    if (!isParentBirthDateInAgeRange(parent.birth_date)) {
      setStepError('parents.errors.age');
      return;
    }
    setStepError(null);
    setActiveStep(1);
  }

  function continueFromMotherStep() {
    setStepError(null);
    setActiveStep(2);
  }

  function addStudent() {
    setStudents((previous) => [
      ...previous,
      {
        key: nextStudentKey.current++,
        name: '',
        gender: null,
        birth_date: null,
        relationship_type: null,
        class_id: null,
      },
    ]);
    setStepError(null);
  }

  function updateStudent(key: number, values: Partial<Omit<StudentDraft, 'key'>>) {
    setStudents((previous) =>
      previous.map((student) => (student.key === key ? { ...student, ...values } : student)),
    );
    setStepError(null);
  }

  function removeStudent(key: number) {
    setStudents((previous) => previous.filter((student) => student.key !== key));
    setStepError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (activeStep !== 2) {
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
    if (
      students.some(
        (student) =>
          !student.name.trim() ||
          (student.gender !== 'male' && student.gender !== 'female') ||
          !student.birth_date ||
          !student.relationship_type ||
          !student.class_id,
      )
    ) {
      event.preventDefault();
      setStepError('parents.errors.invalidStudents');
      return;
    }
    setStepError(null);
  }

  return (
    <Stack gap="lg" py="sm" maw={900}>
      <Group justify="space-between" align="center">
        <Title order={2}>{title}</Title>
        <Button component={Link} to="/dashboard/parents" variant="default">
          {t('parents.cancel')}
        </Button>
      </Group>
      {(error || stepError) && (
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
              />
              <Select
                label={t('parents.nationality')}
                placeholder={t('parents.nationalityPlaceholder')}
                data={countryOptions}
                value={parent.nationality || null}
                onChange={(value) => updateParent('nationality', value ?? '')}
                searchable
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
              />
              <TextInput
                label={t('parents.mobile')}
                type="tel"
                value={parent.mobile_no}
                onChange={(event) => updateParent('mobile_no', event.currentTarget.value)}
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
              <Select
                label={t('parents.status')}
                data={statusOptions}
                value={parent.status}
                onChange={(value) => updateParent('status', value ?? '')}
              />
              <Group justify="flex-end">
                <Button type="button" onClick={continueFromParentStep}>
                  {t('parents.next')}
                </Button>
              </Group>
            </Stack>
          </Stepper.Step>

          <Stepper.Step label={t('parents.steps.mother')} description={t('parents.steps.optional')}>
            <Stack gap="md" mt="md">
              <Title order={4}>{t('parents.motherDetails')}</Title>
              <TextInput
                label={t('parents.motherName')}
                value={parent.mother_name}
                onChange={(event) => updateParent('mother_name', event.currentTarget.value)}
              />
              <TextInput
                label={t('parents.motherMobile')}
                type="tel"
                value={parent.mother_mobile_no}
                onChange={(event) => updateParent('mother_mobile_no', event.currentTarget.value)}
              />
              <Select
                label={t('parents.motherNationality')}
                placeholder={t('parents.nationalityPlaceholder')}
                data={countryOptions}
                value={parent.mother_nationality || null}
                onChange={(value) => updateParent('mother_nationality', value ?? '')}
                searchable
                clearable
              />
              <DateInput
                label={t('parents.motherBirthDate')}
                valueFormat="YYYY-MM-DD"
                value={parent.mother_birth_date || null}
                onChange={(value) => updateParent('mother_birth_date', value ?? '')}
                clearable
              />
              <Group justify="space-between">
                <Button type="button" variant="default" onClick={() => setActiveStep(0)}>
                  {t('parents.previous')}
                </Button>
                <Button type="button" onClick={continueFromMotherStep}>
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
              <Group justify="space-between">
                <Title order={4}>{t('parents.studentsTitle')}</Title>
                <Button leftSection={<IconPlus size={16} />} onClick={addStudent} type="button">
                  {t('parents.addStudent')}
                </Button>
              </Group>
              {students.map((student, index) => (
                <Card key={student.key} withBorder>
                  <Stack gap="sm">
                    <Group justify="space-between">
                      <Text fw={600}>{t('parents.studentNumber', { number: index + 1 })}</Text>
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
                    </Group>
                    <TextInput
                      label={t('students.name')}
                      value={student.name}
                      onChange={(event) =>
                        updateStudent(student.key, { name: event.currentTarget.value })
                      }
                    />
                    <Select
                      label={t('students.gender')}
                      data={[
                        { value: 'male', label: t('students.gender.male') },
                        { value: 'female', label: t('students.gender.female') },
                      ]}
                      value={student.gender}
                      onChange={(value) => updateStudent(student.key, { gender: value })}
                    />
                    <DateInput
                      label={t('students.birthDate')}
                      valueFormat="YYYY-MM-DD"
                      value={student.birth_date}
                      onChange={(value) => updateStudent(student.key, { birth_date: value })}
                      clearable
                    />
                    <Select
                      label={t('students.relationship')}
                      data={relationshipOptions}
                      value={student.relationship_type}
                      onChange={(value) =>
                        updateStudent(student.key, {
                          relationship_type: value as StudentRelationshipType | null,
                        })
                      }
                    />
                    <Select
                      label={t('students.class')}
                      data={classOptions}
                      value={student.class_id}
                      onChange={(value) => updateStudent(student.key, { class_id: value })}
                      searchable
                    />
                  </Stack>
                </Card>
              ))}
              {students.length === 0 && (
                <Text c="dimmed">{t('parents.noStudents')}</Text>
              )}
              <Group justify="space-between">
                <Button type="button" variant="default" onClick={() => setActiveStep(1)}>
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

function EditParentForm({
  title,
  countries,
  initialValues,
  error,
}: SharedParentFormProps & { initialValues?: ParentFormValues }) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const values = initialValues ?? EMPTY_PARENT;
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
        <Title order={2}>{title}</Title>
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
            defaultValue={values.birth_date}
            minDate={birthDateLimits.minDate}
            maxDate={birthDateLimits.maxDate}
            required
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
          <TextInput label={t('parents.job')} name="job" defaultValue={values.job} required />
          <TextInput
            label={t('parents.address')}
            name="address"
            defaultValue={values.address}
            required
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
