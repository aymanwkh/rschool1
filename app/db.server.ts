import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { Kysely, SqliteDialect, type Generated } from 'kysely';
import { fileURLToPath } from 'node:url';

export interface UserTable {
  id: Generated<number>;
  username: string;
  password_hash: string | null;
  role: string;
  status: string;
  school_id: number | null;
}

export interface CountryTable {
  id: Generated<number>;
  name: string;
  phone_code: string;
}

export interface ClassTable {
  id: Generated<number>;
  name: string;
  code: number;
  stage: 'elementary' | 'primary' | 'secondary';
  school_id: number;
}

export interface DepartmentTable {
  id: Generated<number>;
  name: string;
}

export interface ParentTable {
  id: Generated<number>;
  name: string;
  nationality: number;
  birth_date: string | null;
  national_id: string;
  mobile_no: string;
  email: string | null;
  job: string | null;
  address: string | null;
  status: Generated<string>;
  mother_name: string | null;
  mother_mobile_no: string | null;
  mother_nationality: number | null;
  mother_birth_date: string | null;
}

export type StudentRelationshipType = 'son' | 'grand son' | 'brother' | 'aunt';

export interface StudentTable {
  id: Generated<number>;
  name: string;
  gender: string;
  parent_id: number;
  birth_date: string;
  notes: string | null;
  relationship_type: StudentRelationshipType;
}

export interface StudyYearTable {
  id: Generated<number>;
  year_no: number;
  name: string;
  first_semester_date: string;
  second_semester_date: string;
  school_id: number;
}

export interface ExamTable {
  id: Generated<number>;
  name: string;
  school_id: number;
  percent: number;
}

export interface SubjectTable {
  id: Generated<number>;
  name: string;
  school_id: number;
  subject_type: 'single' | 'group';
}

export interface SubjectDetailTable {
  master_subject_id: number;
  detail_subject_id: number;
}

export type ClassSubjectMarkType =
  | 'include in average'
  | 'not include in average'
  | 'pass /not pass';

export interface ClassSubjectTable {
  id: Generated<number>;
  class_id: number;
  subject_id: number;
  min_mark: number;
  max_mark: number;
  mark_type: ClassSubjectMarkType;
}

export interface RegistrationTable {
  id: Generated<number>;
  student_id: number;
  study_year: number;
  class_id: number;
  entry_date: Generated<string>;
}

export interface SchoolTable {
  id: Generated<number>;
  name: string;
  admin_email: string | null;
  expire_date: string | null;
  multi_branch: 'yes' | 'no';
  multi_program: 'yes' | 'no';
  address: string | null;
  logo: string | null;
}

export interface ProgramTable {
  id: Generated<number>;
  name: string;
  school_id: number;
}

export interface BranchTable {
  id: Generated<number>;
  name: string;
  school_id: number;
  address: string;
}

export interface ClassBranchTable {
  class_id: number;
  branch_id: number;
}

export interface ClassProgramTable {
  class_id: number;
  program_id: number;
}

export interface DatabaseSchema {
  users: UserTable;
  countries: CountryTable;
  classes: ClassTable;
  departments: DepartmentTable;
  parents: ParentTable;
  students: StudentTable;
  study_years: StudyYearTable;
  exams: ExamTable;
  subjects: SubjectTable;
  subject_details: SubjectDetailTable;
  class_subjects: ClassSubjectTable;
  registration: RegistrationTable;
  schools: SchoolTable;
  programs: ProgramTable;
  branches: BranchTable;
  class_branches: ClassBranchTable;
  class_programs: ClassProgramTable;
}

const sqliteDb = new Database(fileURLToPath(new URL('../app.db', import.meta.url)));
sqliteDb.pragma('foreign_keys = ON');

const hadUsersTable = Boolean(
  sqliteDb.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'").get(),
);

sqliteDb.exec(`
  CREATE TABLE IF NOT EXISTS schools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    admin_email TEXT,
    expire_date DATE,
    multi_branch TEXT NOT NULL DEFAULT 'no' CHECK (multi_branch IN ('yes', 'no')),
    multi_program TEXT NOT NULL DEFAULT 'no' CHECK (multi_program IN ('yes', 'no')),
    address TEXT,
    logo TEXT
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'viewer',
    status TEXT NOT NULL DEFAULT 'active',
    school_id INTEGER REFERENCES schools(id)
  );

  CREATE TABLE IF NOT EXISTS countries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone_code TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    code INTEGER NOT NULL,
    stage TEXT NOT NULL DEFAULT 'primary',
    school_id INTEGER NOT NULL REFERENCES schools(id),
    UNIQUE (school_id, code)
  );

  CREATE TABLE IF NOT EXISTS departments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS parents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    nationality INTEGER NOT NULL REFERENCES countries(id),
    birth_date TEXT,
    national_id TEXT NOT NULL UNIQUE,
    mobile_no TEXT NOT NULL,
    email TEXT,
    job TEXT,
    address TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    mother_name TEXT,
    mother_mobile_no TEXT,
    mother_nationality INTEGER REFERENCES countries(id),
    mother_birth_date TEXT
  );

  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    gender TEXT NOT NULL,
    parent_id INTEGER NOT NULL REFERENCES parents(id),
    birth_date TEXT NOT NULL,
    notes TEXT,
    relationship_type TEXT NOT NULL
      CHECK (relationship_type IN ('son', 'grand son', 'brother', 'aunt'))
  );

  CREATE TABLE IF NOT EXISTS study_years (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    year_no INTEGER NOT NULL,
    name TEXT NOT NULL,
    first_semester_date TEXT NOT NULL,
    second_semester_date TEXT NOT NULL,
    school_id INTEGER NOT NULL REFERENCES schools(id),
    UNIQUE (school_id, year_no)
  );

  CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    school_id INTEGER NOT NULL REFERENCES schools(id),
    percent REAL NOT NULL CHECK (percent >= 0 AND percent <= 100)
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    school_id INTEGER NOT NULL REFERENCES schools(id),
    subject_type TEXT NOT NULL DEFAULT 'single' CHECK (subject_type IN ('single', 'group'))
  );

  CREATE TABLE IF NOT EXISTS subject_details (
    master_subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    detail_subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    PRIMARY KEY (master_subject_id, detail_subject_id),
    CHECK (master_subject_id <> detail_subject_id)
  );

  CREATE TABLE IF NOT EXISTS class_subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    min_mark INTEGER NOT NULL,
    max_mark INTEGER NOT NULL,
    mark_type TEXT NOT NULL CHECK (
      mark_type IN ('include in average', 'not include in average', 'pass /not pass')
    )
  );

  CREATE TABLE IF NOT EXISTS registration (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL REFERENCES students(id),
    study_year INTEGER NOT NULL REFERENCES study_years(id),
    class_id INTEGER NOT NULL REFERENCES classes(id),
    entry_date TEXT NOT NULL DEFAULT CURRENT_DATE
  );

  CREATE TABLE IF NOT EXISTS programs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    school_id INTEGER NOT NULL REFERENCES schools(id)
  );

  CREATE TABLE IF NOT EXISTS branches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    school_id INTEGER NOT NULL REFERENCES schools(id),
    address TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS class_branches (
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    PRIMARY KEY (class_id, branch_id)
  );

  CREATE TABLE IF NOT EXISTS class_programs (
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    PRIMARY KEY (class_id, program_id)
  );
`);

sqliteDb.transaction(() => {
  const schoolCount = sqliteDb.prepare('SELECT COUNT(*) AS count FROM schools').get() as {
    count: number;
  };
  if (schoolCount.count === 0) {
    sqliteDb.prepare('INSERT INTO schools (name) VALUES (?)').run('المدرسة الافتراضية');
  }

  const countryCount = sqliteDb.prepare('SELECT COUNT(*) AS count FROM countries').get() as {
    count: number;
  };
  if (countryCount.count === 0) {
    const insertCountry = sqliteDb.prepare(
      'INSERT INTO countries (name, phone_code) VALUES (?, ?)',
    );
    for (const [name, phoneCode] of [
      ['السعودية', '+966'],
      ['مصر', '+20'],
      ['الإمارات', '+971'],
      ['الكويت', '+965'],
      ['الولايات المتحدة', '+1'],
    ]) {
      insertCountry.run(name, phoneCode);
    }
  }

  const admin = sqliteDb.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!admin) {
    sqliteDb
      .prepare('INSERT INTO users (username, password_hash, role, status) VALUES (?, ?, ?, ?)')
      .run('admin', bcrypt.hashSync('password123', 10), 'system_admin', 'active');
  }

  if (!hadUsersTable) {
    const insertUser = sqliteDb.prepare(
      'INSERT INTO users (username, password_hash, role, status) VALUES (?, NULL, ?, ?)',
    );
    const seedUsers = [
      ['ahmed.mohamed@example.com', 'system_admin', 'active'],
      ['sara.ali@example.com', 'manager', 'active'],
      ['khaled.hassan@example.com', 'editor', 'active'],
      ['maryam.ibrahim@example.com', 'viewer', 'suspended'],
      ['yousef.abdullah@example.com', 'editor', 'active'],
      ['nour.sami@example.com', 'viewer', 'active'],
      ['layla.mahmoud@example.com', 'manager', 'active'],
      ['omar.fouad@example.com', 'editor', 'suspended'],
      ['huda.mostafa@example.com', 'viewer', 'active'],
    ] as const;
    for (const row of seedUsers) insertUser.run(...row);
  }
})();

export const db = new Kysely<DatabaseSchema>({
  dialect: new SqliteDialect({ database: sqliteDb }),
});
