import {
  ActionIcon,
  Box,
  Button,
  Group,
  Modal,
  MultiSelect,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { DateInput } from '@mantine/dates';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Form,
  Link,
  useActionData,
  useFetcher,
  useLoaderData,
  useNavigation,
} from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react';
import { db } from '~/db.server';
import { requireRole } from '~/session.server';
import { notify } from '~/utils/notify';
import { confirmAction } from '~/utils/confirm';
import { isValidDate } from '~/utils/dates';

type ClassStage = 'primary' | 'secondary';

const STAGES: ClassStage[] = ['primary', 'secondary'];

function isStage(value: string): value is ClassStage {
  return STAGES.includes(value as ClassStage);
}

interface StudyYearRow {
  id: number;
  year_no: number;
  name: string;
  first_semester_date: string;
  second_semester_date: string;
}

interface ExamRow {
  id: number;
  name: string;
  percent: number;
}

interface ClassRow {
  id: number;
  name: string;
  code: number;
  stage: ClassStage;
  branchIds: number[];
  programIds: number[];
}

interface SubjectRow {
  id: number;
  name: string;
  subject_type: 'single' | 'group';
  detailIds: number[];
  detailSubjects: { id: number; name: string }[];
}

interface ProgramRow {
  id: number;
  name: string;
}

interface BranchRow {
  id: number;
  name: string;
  address: string;
}

async function requireSchoolAccess(request: Request, schoolId: number) {
  const user = await requireRole(request, ['system_admin', 'manager']);
  if (user.role === 'manager' && user.schoolId !== schoolId) {
    throw new Response('Forbidden', { status: 403 });
  }
  return user;
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const schoolId = Number(params.schoolId);
  if (!Number.isInteger(schoolId) || schoolId <= 0) {
    throw new Response('Not Found', { status: 404 });
  }
  const user = await requireSchoolAccess(request, schoolId);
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
  const [
    studyYears,
    exams,
    classRows,
    subjectRows,
    subjectDetailRows,
    programs,
    branches,
    classBranchRows,
    classProgramRows,
  ] = await Promise.all([
    db
      .selectFrom('study_years')
      .select(['id', 'year_no', 'name', 'first_semester_date', 'second_semester_date'])
      .where('school_id', '=', school.id)
      .orderBy('year_no', 'asc')
      .execute(),
    db
      .selectFrom('exams')
      .select(['id', 'name', 'percent'])
      .where('school_id', '=', school.id)
      .orderBy('id', 'asc')
      .execute(),
    db
      .selectFrom('classes')
      .select(['id', 'name', 'code', 'stage'])
      .where('school_id', '=', school.id)
      .orderBy('id', 'asc')
      .execute(),
    db
      .selectFrom('subjects')
      .select(['id', 'name', 'subject_type'])
      .where('school_id', '=', school.id)
      .orderBy('name', 'asc')
      .execute(),
    db
      .selectFrom('subject_details')
      .innerJoin('subjects as master', 'master.id', 'subject_details.master_subject_id')
      .innerJoin('subjects as detail', 'detail.id', 'subject_details.detail_subject_id')
      .select([
        'subject_details.master_subject_id as master_subject_id',
        'subject_details.detail_subject_id as detail_subject_id',
        'detail.name as detail_name',
      ])
      .where('master.school_id', '=', school.id)
      .where('detail.school_id', '=', school.id)
      .orderBy('detail.name', 'asc')
      .execute(),
    db
      .selectFrom('programs')
      .select(['id', 'name'])
      .where('school_id', '=', school.id)
      .orderBy('id', 'asc')
      .execute(),
    db
      .selectFrom('branches')
      .select(['id', 'name', 'address'])
      .where('school_id', '=', school.id)
      .orderBy('id', 'asc')
      .execute(),
    db
      .selectFrom('class_branches')
      .innerJoin('branches', 'branches.id', 'class_branches.branch_id')
      .select(['class_branches.class_id as class_id', 'class_branches.branch_id as branch_id'])
      .where('branches.school_id', '=', school.id)
      .execute(),
    db
      .selectFrom('class_programs')
      .innerJoin('programs', 'programs.id', 'class_programs.program_id')
      .select(['class_programs.class_id as class_id', 'class_programs.program_id as program_id'])
      .where('programs.school_id', '=', school.id)
      .execute(),
  ]);
  const branchIdsByClass = new Map<number, number[]>();
  for (const row of classBranchRows) {
    const list = branchIdsByClass.get(row.class_id) ?? [];
    list.push(row.branch_id);
    branchIdsByClass.set(row.class_id, list);
  }
  const programIdsByClass = new Map<number, number[]>();
  for (const row of classProgramRows) {
    const list = programIdsByClass.get(row.class_id) ?? [];
    list.push(row.program_id);
    programIdsByClass.set(row.class_id, list);
  }
  const classes = classRows.map((row) => ({
    ...row,
    branchIds: branchIdsByClass.get(row.id) ?? [],
    programIds: programIdsByClass.get(row.id) ?? [],
  }));
  const detailIdsByMaster = new Map<number, number[]>();
  const detailNamesByMaster = new Map<number, { id: number; name: string }[]>();
  for (const row of subjectDetailRows) {
    const ids = detailIdsByMaster.get(row.master_subject_id) ?? [];
    ids.push(row.detail_subject_id);
    detailIdsByMaster.set(row.master_subject_id, ids);
    const details = detailNamesByMaster.get(row.master_subject_id) ?? [];
    details.push({ id: row.detail_subject_id, name: row.detail_name });
    detailNamesByMaster.set(row.master_subject_id, details);
  }
  const subjects: SubjectRow[] = subjectRows.map((row) => ({
    ...row,
    detailIds: detailIdsByMaster.get(row.id) ?? [],
    detailSubjects: detailNamesByMaster.get(row.id) ?? [],
  }));
  return {
    school,
    studyYears,
    exams,
    classes,
    subjects,
    programs,
    branches,
    canEditSchool: user.role === 'system_admin',
  };
}

function readExamValues(formData: FormData) {
  const name = String(formData.get('name') || '').trim();
  const percentText = String(formData.get('percent') || '').trim();
  const percent = Number(percentText);
  if (!name || !percentText) {
    return { error: 'exams.errors.required' as const };
  }
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    return { error: 'exams.errors.invalidPercent' as const };
  }
  return { values: { name, percent } };
}

async function readScopedStudyYearValues(formData: FormData, expectedSchoolId: number) {
  const yearNoText = String(formData.get('year_no') || '').trim();
  const name = String(formData.get('name') || '').trim();
  const firstSemesterDate = String(formData.get('first_semester_date') || '').trim();
  const secondSemesterDate = String(formData.get('second_semester_date') || '').trim();
  const schoolIdText = String(formData.get('school_id') || '').trim();

  if (!yearNoText || !name || !firstSemesterDate || !secondSemesterDate || !schoolIdText) {
    return { error: 'studyYears.errors.required' as const };
  }
  if (!/^\d+$/.test(yearNoText) || !Number.isSafeInteger(Number(yearNoText)) || Number(yearNoText) <= 0) {
    return { error: 'studyYears.errors.invalidYear' as const };
  }
  if (!isValidDate(firstSemesterDate) || !isValidDate(secondSemesterDate)) {
    return { error: 'studyYears.errors.required' as const };
  }
  const schoolId = Number(schoolIdText);
  if (!/^\d+$/.test(schoolIdText) || !Number.isSafeInteger(schoolId) || schoolId <= 0) {
    return { error: 'studyYears.errors.invalidSetting' as const };
  }
  if (schoolId !== expectedSchoolId) {
    return { error: 'studyYears.errors.invalidSetting' as const };
  }
  return {
    values: {
      year_no: Number(yearNoText),
      name,
      first_semester_date: firstSemesterDate,
      second_semester_date: secondSemesterDate,
      school_id: schoolId,
    },
  };
}

async function readScopedClassValues(formData: FormData, expectedSchoolId: number) {
  const name = String(formData.get('name') || '').trim();
  const codeText = String(formData.get('code') || '').trim();
  const stageValue = String(formData.get('stage') || '').trim();
  if (!name || !isStage(stageValue) || !codeText) {
    return { error: 'classes.errors.required' as const };
  }
  if (!/^\d+$/.test(codeText) || !Number.isSafeInteger(Number(codeText)) || Number(codeText) <= 0) {
    return { error: 'classes.errors.invalidCode' as const };
  }
  const schoolIdText = String(formData.get('school_id') || '').trim();
  if (!/^\d+$/.test(schoolIdText) || !Number.isSafeInteger(Number(schoolIdText)) || Number(schoolIdText) <= 0) {
    return { error: 'classes.errors.invalidSetting' as const };
  }
  const schoolId = Number(schoolIdText);
  if (schoolId !== expectedSchoolId) {
    return { error: 'classes.errors.invalidSetting' as const };
  }
  return {
    values: {
      name,
      code: Number(codeText),
      stage: stageValue,
      school_id: schoolId,
    },
  };
}

async function readScopedSubjectValues(formData: FormData, expectedSchoolId: number) {
  const name = String(formData.get('name') || '').trim();
  const schoolIdText = String(formData.get('school_id') || '').trim();
  const subjectTypeText = String(formData.get('subject_type') || 'single').trim();
  if (!name || !schoolIdText) {
    return { error: 'subjects.errors.required' as const };
  }
  if (!/^\d+$/.test(schoolIdText) || !Number.isSafeInteger(Number(schoolIdText))) {
    return { error: 'subjects.errors.invalidSetting' as const };
  }
  const schoolId = Number(schoolIdText);
  if (schoolId !== expectedSchoolId) {
    return { error: 'subjects.errors.invalidSetting' as const };
  }
  if (subjectTypeText !== 'single' && subjectTypeText !== 'group') {
    return { error: 'subjects.errors.invalidType' as const };
  }

  let detailIds: number[] = [];
  if (subjectTypeText === 'group') {
    const parsed = parseIdList(String(formData.get('detail_subject_ids') || '[]'), 'subjects.errors.invalidDetails');
    if ('error' in parsed) {
      return parsed;
    }
    detailIds = parsed.ids;
    if (detailIds.length === 0) {
      return { error: 'subjects.errors.detailsRequired' as const };
    }
    const validDetails = await db
      .selectFrom('subjects')
      .select('id')
      .where('id', 'in', detailIds)
      .where('school_id', '=', schoolId)
      .where('subject_type', '=', 'single')
      .execute();
    if (validDetails.length !== detailIds.length) {
      return { error: 'subjects.errors.invalidDetails' as const };
    }
  }

  return {
    values: { name, school_id: schoolId, subject_type: subjectTypeText as 'single' | 'group' },
    detailIds,
  };
}

async function replaceSubjectDetails(subjectId: number, detailIds: number[]) {
  await db.deleteFrom('subject_details').where('master_subject_id', '=', subjectId).execute();
  if (detailIds.length > 0) {
    await db
      .insertInto('subject_details')
      .values(detailIds.map((detail_subject_id) => ({ master_subject_id: subjectId, detail_subject_id })))
      .execute();
  }
}

function parseIdList(raw: string, error: string): { ids: number[] } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw || '[]');
  } catch {
    return { error } as const;
  }
  if (!Array.isArray(parsed)) {
    return { error } as const;
  }
  const ids: number[] = [];
  for (const value of parsed) {
    const id = Number(value);
    if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(id) || id <= 0) {
      return { error } as const;
    }
    ids.push(id);
  }
  return { ids: Array.from(new Set(ids)) };
}

async function readScopedClassAssociations(formData: FormData, schoolId: number) {
  const branches = parseIdList(
    String(formData.get('branch_ids') || '[]'),
    'classes.errors.invalidBranches',
  );
  if ('error' in branches) {
    return { error: 'classes.errors.invalidBranches' } as const;
  }
  const programs = parseIdList(
    String(formData.get('program_ids') || '[]'),
    'classes.errors.invalidPrograms',
  );
  if ('error' in programs) {
    return { error: 'classes.errors.invalidPrograms' } as const;
  }

  const [validBranches, validPrograms] = await Promise.all([
    branches.ids.length === 0
      ? Promise.resolve([])
      : db
          .selectFrom('branches')
          .select('id')
          .where('id', 'in', branches.ids)
          .where('school_id', '=', schoolId)
          .execute(),
    programs.ids.length === 0
      ? Promise.resolve([])
      : db
          .selectFrom('programs')
          .select('id')
          .where('id', 'in', programs.ids)
          .where('school_id', '=', schoolId)
          .execute(),
  ]);
  if (validBranches.length !== branches.ids.length) {
    return { error: 'classes.errors.invalidBranches' } as const;
  }
  if (validPrograms.length !== programs.ids.length) {
    return { error: 'classes.errors.invalidPrograms' } as const;
  }
  return { branchIds: branches.ids, programIds: programs.ids } as const;
}

async function replaceClassAssociations(classId: number, branchIds: number[], programIds: number[]) {
  await db.deleteFrom('class_branches').where('class_id', '=', classId).execute();
  if (branchIds.length > 0) {
    await db
      .insertInto('class_branches')
      .values(branchIds.map((branch_id) => ({ class_id: classId, branch_id })))
      .execute();
  }
  await db.deleteFrom('class_programs').where('class_id', '=', classId).execute();
  if (programIds.length > 0) {
    await db
      .insertInto('class_programs')
      .values(programIds.map((program_id) => ({ class_id: classId, program_id })))
      .execute();
  }
}

function isUniqueConstraintViolation(error: unknown) {
  return (
    error instanceof Error &&
    'code' in error &&
    error.code === 'SQLITE_CONSTRAINT_UNIQUE'
  );
}

export async function action({ request, params }: ActionFunctionArgs) {
  const schoolId = Number(params.schoolId);
  if (!Number.isInteger(schoolId) || schoolId <= 0) {
    throw new Response('Not Found', { status: 404 });
  }
  await requireSchoolAccess(request, schoolId);
  const formData = await request.formData();
  const intent = String(formData.get('intent') || '');

  if (intent === 'createExam' || intent === 'updateExam') {
    const result = readExamValues(formData);
    if ('error' in result) {
      return result;
    }
    if (intent === 'createExam') {
      await db
        .insertInto('exams')
        .values({ ...result.values, school_id: schoolId })
        .execute();
      return { success: true as const, intent };
    }
    const id = Number(formData.get('id'));
    if (!Number.isSafeInteger(id) || id <= 0) {
      return { error: 'exams.errors.invalidId' };
    }
    await db
      .updateTable('exams')
      .set(result.values)
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'deleteExam') {
    const id = Number(formData.get('id'));
    if (!Number.isSafeInteger(id) || id <= 0) {
      return { error: 'exams.errors.invalidId' };
    }
    await db
      .deleteFrom('exams')
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'delete') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'studyYears.errors.invalidId' };
    }
    await db
      .deleteFrom('study_years')
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'create' || intent === 'update') {
    const result = await readScopedStudyYearValues(formData, schoolId);
    if ('error' in result) {
      return result;
    }
    if (intent === 'create') {
      try {
        await db.insertInto('study_years').values(result.values).execute();
      } catch (error) {
        if (isUniqueConstraintViolation(error)) {
          return { error: 'studyYears.errors.duplicateYear' };
        }
        throw error;
      }
      return { success: true as const, intent };
    }
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'studyYears.errors.invalidId' };
    }
    try {
      await db
        .updateTable('study_years')
        .set(result.values)
        .where('id', '=', id)
        .where('school_id', '=', schoolId)
        .execute();
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        return { error: 'studyYears.errors.duplicateYear' };
      }
      throw error;
    }
    return { success: true as const, intent };
  }

  if (intent === 'createSubject' || intent === 'updateSubject') {
    const result = await readScopedSubjectValues(formData, schoolId);
    if ('error' in result) {
      return result;
    }
    if (intent === 'createSubject') {
      await db.transaction().execute(async (trx) => {
        const inserted = await trx
          .insertInto('subjects')
          .values(result.values)
          .returning('id')
          .executeTakeFirstOrThrow();
        if (result.detailIds.length > 0) {
          await trx
            .insertInto('subject_details')
            .values(
              result.detailIds.map((detail_subject_id) => ({
                master_subject_id: inserted.id,
                detail_subject_id,
              })),
            )
            .execute();
        }
      });
      return { success: true as const, intent };
    }
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'subjects.errors.invalidId' };
    }
    const existing = await db
      .selectFrom('subjects')
      .select('id')
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .executeTakeFirst();
    if (!existing) {
      return { error: 'subjects.errors.invalidId' };
    }
    await db
      .updateTable('subjects')
      .set(result.values)
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    await replaceSubjectDetails(id, result.detailIds);
    return { success: true as const, intent };
  }

  if (intent === 'deleteClass') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'classes.errors.invalidId' };
    }
    await db
      .deleteFrom('classes')
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'deleteProgram') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'programs.errors.invalidId' };
    }
    await db.deleteFrom('programs').where('id', '=', id).where('school_id', '=', schoolId).execute();
    return { success: true as const, intent };
  }

  if (intent === 'createProgram' || intent === 'updateProgram') {
    const name = String(formData.get('name') || '').trim();
    if (!name) {
      return { error: 'programs.errors.required' };
    }
    if (intent === 'createProgram') {
      await db.insertInto('programs').values({ name, school_id: schoolId }).execute();
      return { success: true as const, intent };
    }
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'programs.errors.invalidId' };
    }
    await db
      .updateTable('programs')
      .set({ name })
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'deleteBranch') {
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'branches.errors.invalidId' };
    }
    await db.deleteFrom('branches').where('id', '=', id).where('school_id', '=', schoolId).execute();
    return { success: true as const, intent };
  }

  if (intent === 'createBranch' || intent === 'updateBranch') {
    const name = String(formData.get('name') || '').trim();
    const address = String(formData.get('address') || '').trim();
    if (!name) {
      return { error: 'branches.errors.required' };
    }
    if (intent === 'createBranch') {
      await db.insertInto('branches').values({ name, school_id: schoolId, address }).execute();
      return { success: true as const, intent };
    }
    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return { error: 'branches.errors.invalidId' };
    }
    await db
      .updateTable('branches')
      .set({ name, address })
      .where('id', '=', id)
      .where('school_id', '=', schoolId)
      .execute();
    return { success: true as const, intent };
  }

  if (intent === 'createClass' || intent === 'updateClass') {
    const result = await readScopedClassValues(formData, schoolId);
    if ('error' in result) {
      return result;
    }
    const associations = await readScopedClassAssociations(formData, schoolId);
    if ('error' in associations) {
      return associations;
    }
    let classId: number;
    if (intent === 'createClass') {
      try {
        const inserted = await db
          .insertInto('classes')
          .values(result.values)
          .returning('id')
          .executeTakeFirstOrThrow();
        classId = Number(inserted.id);
      } catch (error) {
        if (isUniqueConstraintViolation(error)) {
          return { error: 'classes.errors.duplicateCode' };
        }
        throw error;
      }
    } else {
      const id = Number(formData.get('id'));
      if (!Number.isInteger(id) || id <= 0) {
        return { error: 'classes.errors.invalidId' };
      }
      try {
        await db
          .updateTable('classes')
          .set(result.values)
          .where('id', '=', id)
          .where('school_id', '=', schoolId)
          .execute();
      } catch (error) {
        if (isUniqueConstraintViolation(error)) {
          return { error: 'classes.errors.duplicateCode' };
        }
        throw error;
      }
      const existing = await db
        .selectFrom('classes')
        .select('id')
        .where('id', '=', id)
        .where('school_id', '=', schoolId)
        .executeTakeFirst();
      if (!existing) {
        return { error: 'classes.errors.invalidId' };
      }
      classId = id;
    }
    await replaceClassAssociations(classId, associations.branchIds, associations.programIds);
    return { success: true as const, intent };
  }

  return { error: 'studyYears.errors.unknownIntent' };
}

export default function SchoolDetailPage() {
  const { t } = useTranslation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const deleteFetcher = useFetcher<typeof action>();
  const examDeleteFetcher = useFetcher<typeof action>();
  const classDeleteFetcher = useFetcher<typeof action>();
  const programDeleteFetcher = useFetcher<typeof action>();
  const branchDeleteFetcher = useFetcher<typeof action>();
  const [modalOpened, { open: openModal, close: closeModal }] = useDisclosure(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedStudyYear, setSelectedStudyYear] = useState<StudyYearRow | null>(null);
  const [yearNo, setYearNo] = useState('');
  const [yearName, setYearName] = useState('');
  const [firstSemesterDate, setFirstSemesterDate] = useState<string | null>(null);
  const [secondSemesterDate, setSecondSemesterDate] = useState<string | null>(null);
  const [examModalOpened, { open: openExamModal, close: closeExamModal }] = useDisclosure(false);
  const [examModalMode, setExamModalMode] = useState<'create' | 'edit'>('create');
  const [selectedExam, setSelectedExam] = useState<ExamRow | null>(null);
  const [examName, setExamName] = useState('');
  const [examPercent, setExamPercent] = useState('');
  const [classModalOpened, { open: openClassModal, close: classCloseModal }] = useDisclosure(false);
  const [classModalMode, setClassModalMode] = useState<'create' | 'edit'>('create');
  const [selectedClass, setSelectedClass] = useState<ClassRow | null>(null);
  const [className, setClassName] = useState('');
  const [classCode, setClassCode] = useState('');
  const [classStage, setClassStage] = useState<ClassStage>('primary');
  const [classBranchIds, setClassBranchIds] = useState<string[]>([]);
  const [classProgramIds, setClassProgramIds] = useState<string[]>([]);
  const [subjectModalOpened, { open: openSubjectModal, close: closeSubjectModal }] = useDisclosure(false);
  const [subjectModalMode, setSubjectModalMode] = useState<'create' | 'edit'>('create');
  const [selectedSubject, setSelectedSubject] = useState<SubjectRow | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [subjectType, setSubjectType] = useState<'single' | 'group'>('single');
  const [subjectDetailIds, setSubjectDetailIds] = useState<string[]>([]);
  const [programModalOpened, { open: openProgramModal, close: programCloseModal }] = useDisclosure(false);
  const [programModalMode, setProgramModalMode] = useState<'create' | 'edit'>('create');
  const [selectedProgram, setSelectedProgram] = useState<ProgramRow | null>(null);
  const [programName, setProgramName] = useState('');
  const [branchModalOpened, { open: openBranchModal, close: branchCloseModal }] = useDisclosure(false);
  const [branchModalMode, setBranchModalMode] = useState<'create' | 'edit'>('create');
  const [selectedBranch, setSelectedBranch] = useState<BranchRow | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const navigation = useNavigation();
  const isSaving = navigation.state === 'submitting';

  const school = loaderData.school;
  const studyYears = loaderData.studyYears;
  const exams = loaderData.exams;
  const classes = loaderData.classes;
  const subjects = loaderData.subjects;
  const programs = loaderData.programs;
  const branches = loaderData.branches;

  useEffect(() => {
    if (!actionData || !('success' in actionData) || !actionData.success) {
      return;
    }
    if (actionData.intent === 'createExam' || actionData.intent === 'updateExam') {
      closeExamModal();
      notify.success(t(actionData.intent === 'createExam' ? 'exams.notify.create' : 'exams.notify.update'));
    } else if (actionData.intent === 'createYear' || actionData.intent === 'updateYear') {
      closeModal();
      notify.success(t(actionData.intent === 'createYear' ? 'studyYears.notify.create' : 'studyYears.notify.update'));
    } else if (actionData.intent === 'createClass' || actionData.intent === 'updateClass') {
      classCloseModal();
      notify.success(t(actionData.intent === 'createClass' ? 'classes.notify.create' : 'classes.notify.update'));
    } else if (actionData.intent === 'createSubject' || actionData.intent === 'updateSubject') {
      closeSubjectModal();
      notify.success(t(actionData.intent === 'createSubject' ? 'subjects.notify.create' : 'subjects.notify.update'));
    } else if (actionData.intent === 'createProgram' || actionData.intent === 'updateProgram') {
      programCloseModal();
      notify.success(t(actionData.intent === 'createProgram' ? 'programs.notify.create' : 'programs.notify.update'));
    } else if (actionData.intent === 'createBranch' || actionData.intent === 'updateBranch') {
      branchCloseModal();
      notify.success(t(actionData.intent === 'createBranch' ? 'branches.notify.create' : 'branches.notify.update'));
    }
  }, [
    actionData,
    branchCloseModal,
    classCloseModal,
    closeModal,
    closeExamModal,
    closeSubjectModal,
    programCloseModal,
    t,
  ]);

  useEffect(() => {
    if (actionData && 'error' in actionData && typeof actionData.error === 'string') {
      notify.error(t(actionData.error));
    }
  }, [actionData]);

  useEffect(() => {
    const data = deleteFetcher.data;
    if (!data || !('success' in data) || !data.success || data.intent !== 'delete') {
      return;
    }
    notify.success(t('studyYears.notify.delete'));
  }, [deleteFetcher.data]);

  useEffect(() => {
    const data = examDeleteFetcher.data;
    if (!data || !('success' in data) || !data.success || data.intent !== 'deleteExam') {
      return;
    }
    notify.success(t('exams.notify.delete'));
  }, [examDeleteFetcher.data, t]);

  useEffect(() => {
    const data = classDeleteFetcher.data;
    if (!data || !('success' in data) || !data.success || data.intent !== 'deleteClass') {
      return;
    }
    notify.success(t('classes.notify.delete'));
  }, [classDeleteFetcher.data]);

  useEffect(() => {
    const data = programDeleteFetcher.data;
    if (!data || !('success' in data) || !data.success || data.intent !== 'deleteProgram') {
      return;
    }
    notify.success(t('programs.notify.delete'));
  }, [programDeleteFetcher.data]);

  useEffect(() => {
    const data = branchDeleteFetcher.data;
    if (!data || !('success' in data) || !data.success || data.intent !== 'deleteBranch') {
      return;
    }
    notify.success(t('branches.notify.delete'));
  }, [branchDeleteFetcher.data]);

  function startCreateYear() {
    setModalMode('create');
    setSelectedStudyYear(null);
    setYearNo('');
    setYearName('');
    setFirstSemesterDate(null);
    setSecondSemesterDate(null);
    openModal();
  }

  function startCreateExam() {
    setExamModalMode('create');
    setSelectedExam(null);
    setExamName('');
    setExamPercent('');
    openExamModal();
  }

  function startEditExam(exam: ExamRow) {
    setExamModalMode('edit');
    setSelectedExam(exam);
    setExamName(exam.name);
    setExamPercent(String(exam.percent));
    openExamModal();
  }

  async function startDeleteExam(exam: ExamRow) {
    if (await confirmAction(t('exams.confirm.title'), t('exams.confirm.message'))) {
      examDeleteFetcher.submit(
        { intent: 'deleteExam', id: String(exam.id) },
        { method: 'post' },
      );
    }
  }

  function startEditYear(studyYear: StudyYearRow) {
    setModalMode('edit');
    setSelectedStudyYear(studyYear);
    setYearNo(String(studyYear.year_no));
    setYearName(studyYear.name);
    setFirstSemesterDate(studyYear.first_semester_date);
    setSecondSemesterDate(studyYear.second_semester_date);
    openModal();
  }

  async function startDeleteYear(studyYear: StudyYearRow) {
    if (await confirmAction(t('studyYears.confirm.title'), t('studyYears.confirm.message'))) {
      deleteFetcher.submit(
        { intent: 'deleteYear', id: String(studyYear.id) },
        { method: 'post' },
      );
    }
  }

  function startClassCreate() {
    setClassModalMode('create');
    setSelectedClass(null);
    setClassName('');
    setClassCode('');
    setClassStage('primary');
    setClassBranchIds([]);
    setClassProgramIds([]);
    openClassModal();
  }

  function startClassEdit(classRow: ClassRow) {
    setClassModalMode('edit');
    setSelectedClass(classRow);
    setClassName(classRow.name);
    setClassCode(String(classRow.code));
    setClassStage(classRow.stage);
    setClassBranchIds(classRow.branchIds.map(String));
    setClassProgramIds(classRow.programIds.map(String));
    openClassModal();
  }

  function startSubjectCreate() {
    setSubjectModalMode('create');
    setSelectedSubject(null);
    setSubjectName('');
    setSubjectType('single');
    setSubjectDetailIds([]);
    openSubjectModal();
  }

  function startSubjectEdit(subject: SubjectRow) {
    setSubjectModalMode('edit');
    setSelectedSubject(subject);
    setSubjectName(subject.name);
    setSubjectType(subject.subject_type);
    setSubjectDetailIds(subject.detailIds.map(String));
    openSubjectModal();
  }

  async function startClassDelete(classRow: ClassRow) {
    if (await confirmAction(t('classes.confirm.title'), t('classes.confirm.message'))) {
      classDeleteFetcher.submit(
        { intent: 'deleteClass', id: String(classRow.id) },
        { method: 'post' },
      );
    }
  }

  function startProgramCreate() {
    setProgramModalMode('create');
    setSelectedProgram(null);
    setProgramName('');
    openProgramModal();
  }

  function startProgramEdit(program: ProgramRow) {
    setProgramModalMode('edit');
    setSelectedProgram(program);
    setProgramName(program.name);
    openProgramModal();
  }

  async function startProgramDelete(program: ProgramRow) {
    if (await confirmAction(t('programs.confirm.title'), t('programs.confirm.message'))) {
      programDeleteFetcher.submit(
        { intent: 'deleteProgram', id: String(program.id) },
        { method: 'post' },
      );
    }
  }

  function handleProgramSubmit(event: FormEvent<HTMLFormElement>) {
    if (!programName.trim()) {
      event.preventDefault();
    }
  }

  function startBranchCreate() {
    setBranchModalMode('create');
    setSelectedBranch(null);
    setBranchName('');
    setBranchAddress('');
    openBranchModal();
  }

  function startBranchEdit(branch: BranchRow) {
    setBranchModalMode('edit');
    setSelectedBranch(branch);
    setBranchName(branch.name);
    setBranchAddress(branch.address);
    openBranchModal();
  }

  async function startBranchDelete(branch: BranchRow) {
    if (await confirmAction(t('branches.confirm.title'), t('branches.confirm.message'))) {
      branchDeleteFetcher.submit(
        { intent: 'deleteBranch', id: String(branch.id) },
        { method: 'post' },
      );
    }
  }

  function handleBranchSubmit(event: FormEvent<HTMLFormElement>) {
    if (!branchName.trim()) {
      event.preventDefault();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (
      !/^\d+$/.test(yearNo.trim()) ||
      !Number.isSafeInteger(Number(yearNo)) ||
      Number(yearNo) <= 0 ||
      !yearName.trim() ||
      !firstSemesterDate ||
      !isValidDate(firstSemesterDate) ||
      !secondSemesterDate ||
      !isValidDate(secondSemesterDate)
    ) {
      event.preventDefault();
    }
  }

  function handleClassSubmit(event: FormEvent<HTMLFormElement>) {
    if (!className.trim() || !isStage(classStage) || !/^\d+$/.test(classCode.trim()) || Number(classCode) <= 0) {
      event.preventDefault();
    }
  }

  return (
    <Stack gap="lg" py="sm">
      <Title order={2}>{t('schools.title')}</Title>

      <Paper withBorder radius="sm" p="lg">
        <Stack gap="md">
          <Group justify="space-between" align="center">
            <Title order={4}>{t('schools.columnName')}</Title>
            {loaderData.canEditSchool && (
              <Tooltip label={t('schools.edit')}>
                <ActionIcon
                  component={Link}
                  to={`/dashboard/schools/form/${school.id}`}
                  variant="subtle"
                  color="blue"
                  aria-label={t('schools.edit')}
                >
                  <IconEdit size={17} />
                </ActionIcon>
              </Tooltip>
            )}
          </Group>
          <Group align="flex-start" gap="lg" wrap="wrap">
            {school.logo && (
              <img
                src={school.logo}
                alt={school.name}
                style={{
                  width: 80,
                  height: 80,
                  objectFit: 'contain',
                  border: '1px solid var(--mantine-color-default-border)',
                  borderRadius: 6,
                }}
              />
            )}
            <Stack gap="xs">
              <Text size="lg" fw={500}>{school.name}</Text>
              <Group gap="lg" wrap="wrap">
                <Text size="sm">
                  {t('schools.adminEmailLabel')}: {school.admin_email || '—'}
                </Text>
                <Text size="sm">
                  {t('schools.columnExpireDate')}: {school.expire_date || '—'}
                </Text>
                <Text size="sm">
                  {t('schools.columnMultiBranch')}:{' '}
                  {school.multi_branch === 'yes' ? t('schools.yes') : t('schools.no')}
                </Text>
                <Text size="sm">
                  {t('schools.columnMultiProgram')}:{' '}
                  {school.multi_program === 'yes' ? t('schools.yes') : t('schools.no')}
                </Text>
                <Text size="sm">
                  {t('schools.columnAddress')}: {school.address || '—'}
                </Text>
              </Group>
            </Stack>
          </Group>
        </Stack>
      </Paper>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="space-between" align="flex-start">
            <Box>
              <Text size="sm" c="dimmed" mb={4}>
                {t('exams.title')}
              </Text>
            </Box>
            <ActionIcon
              size={42}
              variant="light"
              aria-label={t('exams.add')}
              onClick={startCreateExam}
            >
              <IconPlus size={20} />
            </ActionIcon>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('exams.columnName')}</Table.Th>
                <Table.Th>{t('exams.columnPercent')}</Table.Th>
                <Table.Th w={100}>{t('exams.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {exams.map((exam) => (
                <Table.Tr key={exam.id}>
                  <Table.Td>{exam.name}</Table.Td>
                  <Table.Td>{exam.percent}%</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('exams.edit')}>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          aria-label={t('exams.edit')}
                          onClick={() => startEditExam(exam)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('exams.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('exams.delete')}
                          onClick={() => startDeleteExam(exam)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {exams.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={3}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('exams.empty')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="space-between" align="flex-start">
            <Box>
              <Text size="sm" c="dimmed" mb={4}>
                {t('studyYears.title')}
              </Text>
            </Box>
            <ActionIcon size={42} variant="light" aria-label="ActionIcon with size as a number" onClick={startCreateYear}>
              <IconPlus size={20} />
            </ActionIcon>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('studyYears.columnNumber')}</Table.Th>
                <Table.Th>{t('studyYears.columnName')}</Table.Th>
                <Table.Th>{t('studyYears.columnFirstSemester')}</Table.Th>
                <Table.Th>{t('studyYears.columnSecondSemester')}</Table.Th>
                <Table.Th w={100}>{t('studyYears.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {studyYears.map((studyYear) => (
                <Table.Tr key={studyYear.id}>
                  <Table.Td>{studyYear.year_no}</Table.Td>
                  <Table.Td>{studyYear.name}</Table.Td>
                  <Table.Td>{studyYear.first_semester_date}</Table.Td>
                  <Table.Td>{studyYear.second_semester_date}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('studyYears.edit')}>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          aria-label={t('studyYears.edit')}
                          onClick={() => startEditYear(studyYear)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('studyYears.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('studyYears.delete')}
                          onClick={() => startDeleteYear(studyYear)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {studyYears.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={5}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('studyYears.empty')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="space-between" align="flex-start">
            <Box>
              <Text size="sm" c="dimmed" mb={4}>
                {t('classes.title')}
              </Text>
            </Box>
            <ActionIcon size={42} variant="light" aria-label="ActionIcon with size as a number" onClick={startClassCreate}>
              <IconPlus size={20} />
            </ActionIcon>

          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('classes.columnCode')}</Table.Th>
                <Table.Th>{t('classes.columnName')}</Table.Th>
                <Table.Th>{t('classes.columnStage')}</Table.Th>
                <Table.Th w={100}>{t('classes.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {classes.map((classRow) => (
                <Table.Tr key={classRow.id}>
                  <Table.Td>{classRow.code}</Table.Td>
                  <Table.Td>{classRow.name}</Table.Td>
                  <Table.Td>{t(`classes.stage.${classRow.stage}`)}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('classes.edit')}>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          aria-label={t('classes.edit')}
                          onClick={() => startClassEdit(classRow)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('classes.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('classes.delete')}
                          onClick={() => startClassDelete(classRow)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {classes.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={4}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('classes.empty')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="space-between" align="flex-start">
            <Box>
              <Text size="sm" c="dimmed" mb={4}>
                {t('subjects.title')}
              </Text>
            </Box>
            <ActionIcon
              size={42}
              variant="light"
              aria-label={t('subjects.add')}
              onClick={startSubjectCreate}
            >
              <IconPlus size={20} />
            </ActionIcon>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('subjects.columnName')}</Table.Th>
                <Table.Th>{t('subjects.columnType')}</Table.Th>
                <Table.Th>{t('subjects.columnDetails')}</Table.Th>
                <Table.Th w={100}>{t('subjects.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {subjects.map((subject) => (
                <Table.Tr key={subject.id}>
                  <Table.Td>{subject.name}</Table.Td>
                  <Table.Td>
                    {t(subject.subject_type === 'group' ? 'subjects.typeGroup' : 'subjects.typeSingle')}
                  </Table.Td>
                  <Table.Td>
                    {subject.detailSubjects.length > 0
                      ? subject.detailSubjects.map((detail) => detail.name).join('، ')
                      : '—'}
                  </Table.Td>
                  <Table.Td>
                    <Tooltip label={t('subjects.edit')}>
                      <ActionIcon
                        variant="subtle"
                        color="blue"
                        aria-label={t('subjects.edit')}
                        onClick={() => startSubjectEdit(subject)}
                      >
                        <IconEdit size={17} />
                      </ActionIcon>
                    </Tooltip>
                  </Table.Td>
                </Table.Tr>
              ))}
              {subjects.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={4}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('subjects.empty')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="space-between" align="flex-start">
            <Box>
              <Text size="sm" c="dimmed" mb={4}>
                {t('programs.title')}
              </Text>
            </Box>
            <ActionIcon
              size={42}
              variant="light"
              aria-label={t('programs.add')}
              onClick={startProgramCreate}
            >
              <IconPlus size={20} />
            </ActionIcon>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('programs.columnName')}</Table.Th>
                <Table.Th w={100}>{t('programs.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {programs.map((program) => (
                <Table.Tr key={program.id}>
                  <Table.Td>{program.name}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('programs.edit')}>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          aria-label={t('programs.edit')}
                          onClick={() => startProgramEdit(program)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('programs.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('programs.delete')}
                          onClick={() => startProgramDelete(program)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {programs.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={2}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('programs.empty')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>

      <Paper withBorder radius="sm" p={0}>
        <Stack gap="md" p="md">
          <Group justify="space-between" align="flex-start">
            <Box>
              <Text size="sm" c="dimmed" mb={4}>
                {t('branches.title')}
              </Text>
            </Box>
            <ActionIcon
              size={42}
              variant="light"
              aria-label={t('branches.add')}
              onClick={startBranchCreate}
            >
              <IconPlus size={20} />
            </ActionIcon>
          </Group>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('branches.columnName')}</Table.Th>
                <Table.Th>{t('branches.columnAddress')}</Table.Th>
                <Table.Th w={100}>{t('branches.actionsColumn')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {branches.map((branch) => (
                <Table.Tr key={branch.id}>
                  <Table.Td>{branch.name}</Table.Td>
                  <Table.Td>{branch.address}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t('branches.edit')}>
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          aria-label={t('branches.edit')}
                          onClick={() => startBranchEdit(branch)}
                        >
                          <IconEdit size={17} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={t('branches.delete')}>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t('branches.delete')}
                          onClick={() => startBranchDelete(branch)}
                        >
                          <IconTrash size={17} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {branches.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={3}>
                    <Text ta="center" c="dimmed" py="xl">
                      {t('branches.empty')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>

      <Modal
        opened={examModalOpened}
        onClose={closeExamModal}
        title={examModalMode === 'edit' ? t('exams.edit') : t('exams.add')}
        centered
        size="md"
      >
        <Form method="post">
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={examModalMode === 'edit' ? 'updateExam' : 'createExam'}
            />
            {examModalMode === 'edit' && selectedExam && (
              <input type="hidden" name="id" value={selectedExam.id} />
            )}
            <TextInput
              label={t('exams.nameLabel')}
              name="name"
              value={examName}
              onChange={(event) => setExamName(event.currentTarget.value)}
              required
              autoFocus
            />
            <TextInput
              label={t('exams.percentLabel')}
              name="percent"
              type="number"
              min={0}
              max={100}
              step="any"
              value={examPercent}
              onChange={(event) => setExamPercent(event.currentTarget.value)}
              required
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {examModalMode === 'edit' ? t('exams.saveEdit') : t('exams.saveCreate')}
              </Button>
              <Button variant="default" onClick={closeExamModal} type="button">
                {t('exams.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>

      <Modal
        opened={modalOpened}
        onClose={closeModal}
        title={modalMode === 'edit' ? t('studyYears.editTitle') : t('studyYears.add')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleSubmit}>
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={modalMode === 'edit' ? 'updateYear' : 'createYear'}
            />
            {modalMode === 'edit' && selectedStudyYear && (
              <input type="hidden" name="id" value={selectedStudyYear.id} />
            )}
            <input type="hidden" name="school_id" value={String(school.id)} />
            <TextInput
              label={t('studyYears.numberLabel')}
              name="year_no"
              type="number"
              min={1}
              value={yearNo}
              onChange={(event) => setYearNo(event.currentTarget.value)}
              required
              autoFocus
            />
            <TextInput
              label={t('studyYears.nameLabel')}
              name="name"
              value={yearName}
              onChange={(event) => setYearName(event.currentTarget.value)}
              required
            />
            <DateInput
              label={t('studyYears.firstSemesterDateLabel')}
              name="first_semester_date"
              valueFormat="YYYY-MM-DD"
              value={firstSemesterDate}
              onChange={setFirstSemesterDate}
              required
            />
            <DateInput
              label={t('studyYears.secondSemesterDateLabel')}
              name="second_semester_date"
              valueFormat="YYYY-MM-DD"
              value={secondSemesterDate}
              onChange={setSecondSemesterDate}
              required
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {modalMode === 'edit' ? t('studyYears.saveEdit') : t('studyYears.saveCreate')}
              </Button>
              <Button variant="default" onClick={closeModal} type="button">
                {t('studyYears.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>

      <Modal
        opened={classModalOpened}
        onClose={classCloseModal}
        title={classModalMode === 'edit' ? t('classes.editTitle') : t('classes.addClass')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleClassSubmit}>
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={classModalMode === 'edit' ? 'updateClass' : 'createClass'}
            />
            {classModalMode === 'edit' && selectedClass && (
              <input type="hidden" name="id" value={selectedClass.id} />
            )}
            <input type="hidden" name="school_id" value={String(school.id)} />
            <TextInput
              label={t('classes.nameLabel')}
              name="name"
              value={className}
              onChange={(event) => setClassName(event.currentTarget.value)}
              required
              autoFocus
            />
            <TextInput
              label={t('classes.codeLabel')}
              name="code"
              type="number"
              min={1}
              value={classCode}
              onChange={(event) => setClassCode(event.currentTarget.value)}
              required
            />
            <Select
              label={t('classes.stageLabel')}
              name="stage"
              data={[
                { value: 'primary', label: t('classes.stage.primary') },
                { value: 'secondary', label: t('classes.stage.secondary') },
              ]}
              value={classStage}
              onChange={(value) => { if (value) setClassStage(value as ClassStage); }}
              allowDeselect={false}
              required
            />
            <input type="hidden" name="branch_ids" value={JSON.stringify(classBranchIds)} />
            <MultiSelect
              label={t('classes.branchesLabel')}
              placeholder={t('classes.branchesPlaceholder')}
              data={branches.map((branch) => ({
                value: String(branch.id),
                label: branch.name,
              }))}
              value={classBranchIds}
              onChange={setClassBranchIds}
              searchable
              clearable
              nothingFoundMessage={t('classes.nothingFound')}
            />
            <input type="hidden" name="program_ids" value={JSON.stringify(classProgramIds)} />
            <MultiSelect
              label={t('classes.programsLabel')}
              placeholder={t('classes.programsPlaceholder')}
              data={programs.map((program) => ({
                value: String(program.id),
                label: program.name,
              }))}
              value={classProgramIds}
              onChange={setClassProgramIds}
              searchable
              clearable
              nothingFoundMessage={t('classes.nothingFound')}
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {classModalMode === 'edit' ? t('classes.saveEdit') : t('classes.saveCreate')}
              </Button>
              <Button variant="default" onClick={classCloseModal} type="button">
                {t('classes.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>

      <Modal
        opened={subjectModalOpened}
        onClose={closeSubjectModal}
        title={subjectModalMode === 'edit' ? t('subjects.edit') : t('subjects.add')}
        centered
        size="md"
      >
        <Form method="post">
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={subjectModalMode === 'edit' ? 'updateSubject' : 'createSubject'}
            />
            {subjectModalMode === 'edit' && selectedSubject && (
              <input type="hidden" name="id" value={selectedSubject.id} />
            )}
            <input type="hidden" name="school_id" value={String(school.id)} />
            <input type="hidden" name="detail_subject_ids" value={JSON.stringify(subjectDetailIds)} />
            <TextInput
              label={t('subjects.nameLabel')}
              name="name"
              value={subjectName}
              onChange={(event) => setSubjectName(event.currentTarget.value)}
              required
              autoFocus
            />
            <Select
              label={t('subjects.typeLabel')}
              name="subject_type"
              data={[
                { value: 'single', label: t('subjects.typeSingle') },
                { value: 'group', label: t('subjects.typeGroup') },
              ]}
              value={subjectType}
              onChange={(value) => {
                if (value === 'single' || value === 'group') {
                  setSubjectType(value);
                  if (value === 'single') setSubjectDetailIds([]);
                }
              }}
              allowDeselect={false}
            />
            {subjectType === 'group' && (
              <MultiSelect
                label={t('subjects.detailsLabel')}
                placeholder={t('subjects.detailsPlaceholder')}
                data={subjects
                  .filter(
                    (item) => item.subject_type === 'single' && item.id !== selectedSubject?.id,
                  )
                  .map((item) => ({
                    value: String(item.id),
                    label: item.name,
                  }))}
                value={subjectDetailIds}
                onChange={setSubjectDetailIds}
                searchable
                clearable
                nothingFoundMessage={t('classes.nothingFound')}
                required
              />
            )}
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {subjectModalMode === 'edit' ? t('subjects.saveEdit') : t('subjects.saveCreate')}
              </Button>
              <Button variant="default" onClick={closeSubjectModal} type="button">
                {t('subjects.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>

      <Modal
        opened={programModalOpened}
        onClose={programCloseModal}
        title={programModalMode === 'edit' ? t('programs.edit') : t('programs.add')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleProgramSubmit}>
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={programModalMode === 'edit' ? 'updateProgram' : 'createProgram'}
            />
            {programModalMode === 'edit' && selectedProgram && (
              <input type="hidden" name="id" value={selectedProgram.id} />
            )}
            <TextInput
              label={t('programs.nameLabel')}
              name="name"
              value={programName}
              onChange={(event) => setProgramName(event.currentTarget.value)}
              required
              autoFocus
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {programModalMode === 'edit' ? t('programs.saveEdit') : t('programs.saveCreate')}
              </Button>
              <Button variant="default" onClick={programCloseModal} type="button">
                {t('programs.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>

      <Modal
        opened={branchModalOpened}
        onClose={branchCloseModal}
        title={branchModalMode === 'edit' ? t('branches.edit') : t('branches.add')}
        centered
        size="md"
      >
        <Form method="post" onSubmit={handleBranchSubmit}>
          <Stack gap="md">
            <input
              type="hidden"
              name="intent"
              value={branchModalMode === 'edit' ? 'updateBranch' : 'createBranch'}
            />
            {branchModalMode === 'edit' && selectedBranch && (
              <input type="hidden" name="id" value={selectedBranch.id} />
            )}
            <TextInput
              label={t('branches.nameLabel')}
              name="name"
              value={branchName}
              onChange={(event) => setBranchName(event.currentTarget.value)}
              required
              autoFocus
            />
            <TextInput
              label={t('branches.addressLabel')}
              name="address"
              value={branchAddress}
              onChange={(event) => setBranchAddress(event.currentTarget.value)}
            />
            <Group justify="flex-start" mt="sm">
              <Button type="submit" loading={isSaving}>
                {branchModalMode === 'edit' ? t('branches.saveEdit') : t('branches.saveCreate')}
              </Button>
              <Button variant="default" onClick={branchCloseModal} type="button">
                {t('branches.cancel')}
              </Button>
            </Group>
          </Stack>
        </Form>
      </Modal>

    </Stack>
  );
}
