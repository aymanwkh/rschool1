import { db, type StudentRelationshipType } from '~/db.server';
import { isParentBirthDateInAgeRange } from '~/parents.utils';
import { getCurrentStudyYear } from '~/study-years.server';

export interface ParentFormValues {
  name: string;
  nationality: string;
  birth_date: string;
  national_id: string;
  mobile_no: string;
  email: string;
  job: string;
  address: string;
  status: string;
  mother_name: string;
  mother_mobile_no: string;
  mother_nationality: string;
  mother_birth_date: string;
}

export interface StudentRegistrationInput {
  name: string;
  gender: 'male' | 'female';
  birth_date: string;
  relationship_type: StudentRelationshipType;
  class_id: number;
}

interface ParentRecord {
  name: string;
  nationality: number;
  birth_date: string | null;
  national_id: string;
  mobile_no: string;
  email: string | null;
  job: string | null;
  address: string | null;
  mother_name: string | null;
  mother_mobile_no: string | null;
  mother_nationality: number | null;
  mother_birth_date: string | null;
}

type ParentValidationError =
  | 'parents.errors.required'
  | 'parents.errors.age'
  | 'parents.errors.invalidNationality'
  | 'parents.errors.invalidMotherNationality'
  | 'parents.errors.invalidStatus'
  | 'parents.errors.duplicateNationalId';

type ParentValidationResult =
  | { parent: ParentRecord; status: string }
  | { error: ParentValidationError; values: ParentFormValues };

async function validateParentValues(
  values: ParentFormValues,
  parentId?: number,
): Promise<ParentValidationResult> {
  if (
    !values.name ||
    !values.nationality ||
    !values.national_id ||
    !values.mobile_no
  ) {
    return { error: 'parents.errors.required' as const, values };
  }

  if (values.birth_date && !isParentBirthDateInAgeRange(values.birth_date)) {
    return { error: 'parents.errors.age' as const, values };
  }

  const nationality = Number(values.nationality);
  if (!Number.isInteger(nationality) || nationality <= 0) {
    return { error: 'parents.errors.invalidNationality' as const, values };
  }

  const status = values.status || 'active';
  if (status !== 'active' && status !== 'suspended') {
    return { error: 'parents.errors.invalidStatus' as const, values };
  }

  const country = await db
    .selectFrom('countries')
    .select('id')
    .where('id', '=', nationality)
    .executeTakeFirst();
  if (!country) {
    return { error: 'parents.errors.invalidNationality' as const, values };
  }

  let motherNationality: number | null = null;
  if (values.mother_nationality) {
    motherNationality = Number(values.mother_nationality);
    if (!Number.isInteger(motherNationality) || motherNationality <= 0) {
      return { error: 'parents.errors.invalidMotherNationality' as const, values };
    }
    const motherCountry = await db
      .selectFrom('countries')
      .select('id')
      .where('id', '=', motherNationality)
      .executeTakeFirst();
    if (!motherCountry) {
      return { error: 'parents.errors.invalidMotherNationality' as const, values };
    }
  }

  let duplicateQuery = db
    .selectFrom('parents')
    .select('id')
    .where('national_id', '=', values.national_id);
  if (parentId !== undefined) {
    duplicateQuery = duplicateQuery.where('id', '!=', parentId);
  }
  if (await duplicateQuery.executeTakeFirst()) {
    return { error: 'parents.errors.duplicateNationalId' as const, values };
  }

  const parent: ParentRecord = {
    name: values.name,
    nationality,
    birth_date: values.birth_date || null,
    national_id: values.national_id,
    mobile_no: values.mobile_no,
    email: values.email || null,
    job: values.job || null,
    address: values.address || null,
    mother_name: values.mother_name || null,
    mother_mobile_no: values.mother_mobile_no || null,
    mother_nationality: motherNationality,
    mother_birth_date: values.mother_birth_date || null,
  };
  return { parent, status };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const STUDENT_RELATIONSHIPS: ReadonlySet<string> = new Set([
  'son',
  'grand son',
  'brother',
  'aunt',
]);

export function readStudentRegistrationInputs(formData: FormData) {
  const rawStudents = formData.get('students');
  let parsedStudents: unknown;
  try {
    parsedStudents = JSON.parse(typeof rawStudents === 'string' ? rawStudents : '');
  } catch (error) {
    if (error instanceof SyntaxError) {
      return { error: 'parents.errors.invalidStudents' as const };
    }
    throw error;
  }

  if (!Array.isArray(parsedStudents) || parsedStudents.length === 0) {
    return { error: 'parents.errors.studentRequired' as const };
  }

  const students: StudentRegistrationInput[] = [];
  for (const candidate of parsedStudents) {
    if (!isRecord(candidate)) {
      return { error: 'parents.errors.invalidStudents' as const };
    }

    const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
    const gender = typeof candidate.gender === 'string' ? candidate.gender : '';
    const birthDate =
      typeof candidate.birth_date === 'string' ? candidate.birth_date : '';
    const relationship =
      typeof candidate.relationship_type === 'string'
        ? candidate.relationship_type
        : '';
    const classId = Number(candidate.class_id);

    if (
      !name ||
      (gender !== 'male' && gender !== 'female') ||
      !isValidDate(birthDate) ||
      !STUDENT_RELATIONSHIPS.has(relationship) ||
      !Number.isInteger(classId) ||
      classId <= 0
    ) {
      return { error: 'parents.errors.invalidStudents' as const };
    }

    students.push({
      name,
      gender,
      birth_date: birthDate,
      relationship_type: relationship as StudentRelationshipType,
      class_id: classId,
    });
  }

  return { students };
}

export async function createParentWithStudents(
  values: ParentFormValues,
  students: StudentRegistrationInput[],
) {
  const validation = await validateParentValues(values);
  if ('error' in validation) {
    return validation;
  }

  const classIds = [...new Set(students.map((student) => student.class_id))];
  const matchingClasses = await db
    .selectFrom('classes')
    .select('id')
    .where('id', 'in', classIds)
    .execute();
  if (matchingClasses.length !== classIds.length) {
    return { error: 'parents.errors.invalidStudents' as const, values };
  }

  const studyYear = await getCurrentStudyYear();
  if (!studyYear) {
    return { error: 'parents.errors.noCurrentStudyYear' as const, values };
  }

  const parentId = await db.transaction().execute(async (transaction) => {
    const insertedParent = await transaction
      .insertInto('parents')
      .values(validation.parent)
      .executeTakeFirstOrThrow();
    const id = Number(insertedParent.insertId);

    for (const student of students) {
      const insertedStudent = await transaction
        .insertInto('students')
        .values({
          name: student.name,
          gender: student.gender,
          parent_id: id,
          birth_date: student.birth_date,
          notes: null,
          relationship_type: student.relationship_type,
        })
        .executeTakeFirstOrThrow();
      await transaction
        .insertInto('registration')
        .values({
          student_id: Number(insertedStudent.insertId),
          study_year: studyYear.id,
          class_id: student.class_id,
        })
        .execute();
    }

    return id;
  });

  return { parentId };
}

export function readParentFormValues(formData: FormData): ParentFormValues {
  return {
    name: String(formData.get('name') || '').trim(),
    nationality: String(formData.get('nationality') || '').trim(),
    birth_date: String(formData.get('birth_date') || '').trim(),
    national_id: String(formData.get('national_id') || '').trim(),
    mobile_no: String(formData.get('mobile_no') || '').trim(),
    email: String(formData.get('email') || '').trim(),
    job: String(formData.get('job') || '').trim(),
    address: String(formData.get('address') || '').trim(),
    status: String(formData.get('status') || '').trim(),
    mother_name: String(formData.get('mother_name') || '').trim(),
    mother_mobile_no: String(formData.get('mother_mobile_no') || '').trim(),
    mother_nationality: String(formData.get('mother_nationality') || '').trim(),
    mother_birth_date: String(formData.get('mother_birth_date') || '').trim(),
  };
}

export async function loadParentFormOptions() {
  return db
    .selectFrom('countries')
    .select(['id', 'name'])
    .orderBy('name', 'asc')
    .execute();
}

export async function saveParent(values: ParentFormValues, parentId?: number) {
  const validation = await validateParentValues(values, parentId);
  if ('error' in validation) {
    return validation;
  }

  if (parentId === undefined) {
    const result = await db
      .insertInto('parents')
      .values(validation.parent)
      .executeTakeFirstOrThrow();
    return { parentId: Number(result.insertId) };
  }

  const result = await db
    .updateTable('parents')
    .set({ ...validation.parent, status: validation.status })
    .where('id', '=', parentId)
    .executeTakeFirst();
  if (result.numUpdatedRows === 0n) {
    return { error: 'parents.errors.invalidId' as const, values };
  }
  return { parentId };
}
