import Database from 'better-sqlite3';
import { Kysely, SqliteDialect, type Generated } from 'kysely';
import bcrypt from 'bcryptjs';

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

export type ClassStage = 'primary' | 'secondary';

export interface ClassTable {
  id: Generated<number>;
  name: string;
  code: number;
  stage: ClassStage;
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

export type SubjectType = 'single' | 'group';

export interface SubjectTable {
  id: Generated<number>;
  name: string;
  school_id: number;
  subject_type: SubjectType;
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

export type YesNo = 'yes' | 'no';

export interface SchoolTable {
  id: Generated<number>;
  name: string;
  admin_email: string | null;
  expire_date: string | null;
  multi_branch: YesNo;
  multi_program: YesNo;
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

const sqliteDb = new Database('app.db');
sqliteDb.pragma('foreign_keys = ON');

export const db = new Kysely<DatabaseSchema>({
  dialect: new SqliteDialect({ database: sqliteDb }),
});

const USERS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'viewer',
    status TEXT NOT NULL DEFAULT 'active',
    school_id INTEGER REFERENCES schools(id)
  );
`;

const COUNTRIES_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS countries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone_code TEXT NOT NULL
  );
`;

const CLASSES_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    code INTEGER NOT NULL,
    stage TEXT NOT NULL DEFAULT 'primary',
    school_id INTEGER NOT NULL REFERENCES schools(id),
    UNIQUE (school_id, code)
  );
`;

const DEPARTMENTS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS departments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL
  );
`;

const PARENTS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS parents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    nationality INTEGER NOT NULL,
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
    mother_birth_date TEXT,
    FOREIGN KEY (nationality) REFERENCES countries(id)
  );
`;

const STUDENTS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    gender TEXT NOT NULL,
    parent_id INTEGER NOT NULL,
    birth_date TEXT NOT NULL,
    notes TEXT,
    relationship_type TEXT NOT NULL
      CHECK (relationship_type IN ('son', 'grand son', 'brother', 'aunt')),
    FOREIGN KEY (parent_id) REFERENCES parents(id)
  );
`;

const STUDY_YEARS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS study_years (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    year_no INTEGER NOT NULL,
    name TEXT NOT NULL,
    first_semester_date TEXT NOT NULL,
    second_semester_date TEXT NOT NULL,
    school_id INTEGER NOT NULL REFERENCES schools(id),
    UNIQUE (school_id, year_no)
  );
`;

const EXAMS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    school_id INTEGER NOT NULL REFERENCES schools(id),
    percent REAL NOT NULL CHECK (percent >= 0 AND percent <= 100)
  );
`;

const SUBJECTS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    school_id INTEGER NOT NULL REFERENCES schools(id),
    subject_type TEXT NOT NULL DEFAULT 'single' CHECK (subject_type IN ('single', 'group'))
  );
`;

const SUBJECT_DETAILS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS subject_details (
    master_subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    detail_subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    PRIMARY KEY (master_subject_id, detail_subject_id),
    CHECK (master_subject_id <> detail_subject_id)
  );
`;

const CLASS_SUBJECTS_TABLE_SQL = `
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
`;

const REGISTRATION_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS registration (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    study_year INTEGER NOT NULL,
    class_id INTEGER NOT NULL,
    entry_date TEXT NOT NULL DEFAULT CURRENT_DATE,
    FOREIGN KEY (student_id) REFERENCES students(id),
    FOREIGN KEY (study_year) REFERENCES study_years(id),
    FOREIGN KEY (class_id) REFERENCES classes(id)
  );
`;

const SCHOOLS_TABLE_SQL = `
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
`;

const PROGRAMS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS programs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    school_id INTEGER NOT NULL REFERENCES schools(id)
  );
`;

const BRANCHES_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS branches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    school_id INTEGER NOT NULL REFERENCES schools(id),
    address TEXT NOT NULL DEFAULT ''
  );
`;

const CLASS_BRANCHES_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS class_branches (
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    PRIMARY KEY (class_id, branch_id)
  );
`;

const CLASS_PROGRAMS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS class_programs (
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    PRIMARY KEY (class_id, program_id)
  );
`;

function tableExists(name: string) {
  return Boolean(
    sqliteDb.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(name),
  );
}

function columnNames(table: string) {
  return (sqliteDb.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(
    (column) => column.name,
  );
}

const hadDirectoryUsers = tableExists('directory_users');
const hadUsers = tableExists('users');
const existingUserColumns = hadUsers ? columnNames('users') : [];
const hasUnifiedUsers =
  hadUsers &&
  ((existingUserColumns.includes('name') && existingUserColumns.includes('email')) ||
    (existingUserColumns.includes('username') &&
      existingUserColumns.includes('password_hash') &&
      existingUserColumns.includes('role') &&
      existingUserColumns.includes('status') &&
      existingUserColumns.includes('school_id')));

// Migrate legacy `users` + `directory_users` tables into a single `users` table.
if (hadDirectoryUsers || (hadUsers && !hasUnifiedUsers)) {
  sqliteDb.transaction(() => {
    sqliteDb.exec('DROP TABLE IF EXISTS users_merged;');
    sqliteDb.exec(`
      CREATE TABLE users_merged (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT,
        role TEXT NOT NULL DEFAULT 'viewer',
        status TEXT NOT NULL DEFAULT 'active',
        school_id INTEGER REFERENCES schools(id)
      );
    `);

    const usedEmails = new Set<string>();
    const usedUsernames = new Set<string>();

    if (hadDirectoryUsers) {
      const directoryUsers = sqliteDb
        .prepare('SELECT name, email, role, status FROM directory_users')
        .all() as {
        name: string;
        email: string;
        role: string;
        status: string;
      }[];

      const insertDirectoryUser = sqliteDb.prepare(`
        INSERT INTO users_merged (name, email, username, password_hash, role, status)
        VALUES (@name, @email, @email, NULL, @role, @status)
      `);

      for (const row of directoryUsers) {
        usedEmails.add(row.email.toLowerCase());
        usedUsernames.add(row.email.toLowerCase());
        insertDirectoryUser.run(row);
      }
    }

    if (hadUsers && existingUserColumns.includes('username')) {
      const authUsers = sqliteDb
        .prepare(
          `SELECT ${existingUserColumns.includes('password_hash') ? 'password_hash' : 'NULL AS password_hash'}, username FROM users`,
        )
        .all() as { username: string; password_hash: string | null }[];

      const insertAuthUser = sqliteDb.prepare(`
        INSERT INTO users_merged (name, email, username, password_hash, role, status)
        VALUES (@name, @email, @username, @password_hash, @role, 'active')
      `);

      for (const row of authUsers) {
        const baseUsername = row.username || `user${usedUsernames.size + 1}`;
        let username = baseUsername;
        let suffix = 1;
        while (usedUsernames.has(username.toLowerCase())) {
          username = `${baseUsername}${suffix++}`;
        }

        const baseEmail = `${username}@example.com`;
        let email = baseEmail;
        suffix = 1;
        while (usedEmails.has(email.toLowerCase())) {
          email = `${username}${suffix++}@example.com`;
        }

        usedEmails.add(email.toLowerCase());
        usedUsernames.add(username.toLowerCase());
        insertAuthUser.run({
          name: username,
          email,
          username,
          password_hash: row.password_hash,
          role: username === 'admin' ? 'system_admin' : 'viewer',
        });
      }
    }

    sqliteDb.exec('DROP TABLE IF EXISTS directory_users;');
    sqliteDb.exec('DROP TABLE IF EXISTS users;');
    sqliteDb.exec('ALTER TABLE users_merged RENAME TO users;');
  })();
}

sqliteDb.exec(USERS_TABLE_SQL);
sqliteDb.exec(COUNTRIES_TABLE_SQL);

// Drop legacy subject_classes table
sqliteDb.exec('DROP TABLE IF EXISTS subject_classes;');

// Rename legacy settings table to schools
if (tableExists('settings') && !tableExists('schools')) {
  sqliteDb.exec('ALTER TABLE settings RENAME TO schools;');
}
sqliteDb.exec(SCHOOLS_TABLE_SQL);
sqliteDb.exec(EXAMS_TABLE_SQL);

if (!columnNames('users').includes('school_id')) {
  sqliteDb.exec('ALTER TABLE users ADD COLUMN school_id INTEGER REFERENCES schools(id)');
}

const userColumns = columnNames('users');
if (userColumns.includes('name') || userColumns.includes('email')) {
  sqliteDb.pragma('foreign_keys = OFF');
  sqliteDb.transaction(() => {
    sqliteDb.exec(`
      CREATE TABLE users_without_name_email (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT,
        role TEXT NOT NULL DEFAULT 'viewer',
        status TEXT NOT NULL DEFAULT 'active',
        school_id INTEGER REFERENCES schools(id)
      );
    `);
    sqliteDb.exec(`
      INSERT INTO users_without_name_email (id, username, password_hash, role, status, school_id)
      SELECT id, username, password_hash, role, status, school_id FROM users;
    `);
    sqliteDb.exec('DROP TABLE users;');
    sqliteDb.exec('ALTER TABLE users_without_name_email RENAME TO users;');
  })();
  sqliteDb.pragma('foreign_keys = ON');
}

// Add school detail columns to existing databases
const schoolColumns = columnNames('schools');
if (!schoolColumns.includes('expire_date')) {
  sqliteDb.exec('ALTER TABLE schools ADD COLUMN expire_date DATE');
}
if (!schoolColumns.includes('multi_branch')) {
  sqliteDb.exec(
    "ALTER TABLE schools ADD COLUMN multi_branch TEXT NOT NULL DEFAULT 'no' CHECK (multi_branch IN ('yes', 'no'))",
  );
}
if (!schoolColumns.includes('multi_program')) {
  sqliteDb.exec(
    "ALTER TABLE schools ADD COLUMN multi_program TEXT NOT NULL DEFAULT 'no' CHECK (multi_program IN ('yes', 'no'))",
  );
}
if (!schoolColumns.includes('address')) {
  sqliteDb.exec('ALTER TABLE schools ADD COLUMN address TEXT');
}
if (!schoolColumns.includes('logo')) {
  sqliteDb.exec('ALTER TABLE schools ADD COLUMN logo TEXT');
}
if (!schoolColumns.includes('admin_email')) {
  sqliteDb.exec('ALTER TABLE schools ADD COLUMN admin_email TEXT');
}

sqliteDb.exec(PROGRAMS_TABLE_SQL);
sqliteDb.exec(BRANCHES_TABLE_SQL);
sqliteDb.exec(CLASS_BRANCHES_TABLE_SQL);
sqliteDb.exec(CLASS_PROGRAMS_TABLE_SQL);

// Rebuild tables whose foreign keys still reference the old settings table name
function tableSql(name: string) {
  return (
    sqliteDb
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(name) as { sql: string } | undefined
  )?.sql;
}
if (tableExists('study_years') && /REFERENCES\s+settings\s*\(/i.test(tableSql('study_years') || '')) {
  sqliteDb.pragma('foreign_keys = OFF');
  sqliteDb.transaction(() => {
    sqliteDb.exec(`
      CREATE TABLE study_years_schools (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        year_no INTEGER NOT NULL,
        name TEXT NOT NULL,
        first_semester_date TEXT NOT NULL,
        second_semester_date TEXT NOT NULL,
        setting_id INTEGER NOT NULL REFERENCES schools(id)
      );
    `);
    sqliteDb.exec(`
      INSERT INTO study_years_schools
      SELECT id, year_no, name, first_semester_date, second_semester_date, setting_id
      FROM study_years;
    `);
    sqliteDb.exec('DROP TABLE study_years;');
    sqliteDb.exec('ALTER TABLE study_years_schools RENAME TO study_years;');
  })();
  sqliteDb.pragma('foreign_keys = ON');
}
if (tableExists('classes') && /REFERENCES\s+settings\s*\(/i.test(tableSql('classes') || '')) {
  sqliteDb.pragma('foreign_keys = OFF');
  sqliteDb.transaction(() => {
    sqliteDb.exec(`
      CREATE TABLE classes_schools (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        code INTEGER NOT NULL,
        stage TEXT NOT NULL DEFAULT 'primary',
        setting_id INTEGER NOT NULL REFERENCES schools(id)
      );
    `);
    sqliteDb.exec(`
      INSERT INTO classes_schools (id, name, code, stage, setting_id)
      SELECT id, name, code, stage, setting_id FROM classes;
    `);
    sqliteDb.exec('DROP TABLE classes;');
    sqliteDb.exec('ALTER TABLE classes_schools RENAME TO classes;');
  })();
  sqliteDb.pragma('foreign_keys = ON');
}
if (tableExists('subjects') && /REFERENCES\s+settings\s*\(/i.test(tableSql('subjects') || '')) {
  sqliteDb.pragma('foreign_keys = OFF');
  sqliteDb.transaction(() => {
    sqliteDb.exec(`
      CREATE TABLE subjects_schools (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        setting_id INTEGER NOT NULL REFERENCES schools(id)
      );
    `);
    sqliteDb.exec(`
      INSERT INTO subjects_schools (id, name, setting_id)
      SELECT id, name, setting_id FROM subjects;
    `);
    sqliteDb.exec('DROP TABLE subjects;');
    sqliteDb.exec('ALTER TABLE subjects_schools RENAME TO subjects;');
  })();
  sqliteDb.pragma('foreign_keys = ON');
}
sqliteDb.exec(CLASSES_TABLE_SQL);
sqliteDb.exec(DEPARTMENTS_TABLE_SQL);
sqliteDb.exec(PARENTS_TABLE_SQL);

// Seed a default school so classes and study years always have a school to reference
const schoolCount = sqliteDb
  .prepare('SELECT COUNT(*) as count FROM schools')
  .get() as { count: number };
if (schoolCount.count === 0) {
  sqliteDb.prepare('INSERT INTO schools (name) VALUES (?)').run('المدرسة الافتراضية');
}

const parentColumns = new Set(columnNames('parents'));
if (!parentColumns.has('mother_name')) {
  sqliteDb.exec('ALTER TABLE parents ADD COLUMN mother_name TEXT');
}
if (!parentColumns.has('mother_mobile_no')) {
  sqliteDb.exec('ALTER TABLE parents ADD COLUMN mother_mobile_no TEXT');
}
if (!parentColumns.has('mother_nationality')) {
  sqliteDb.exec('ALTER TABLE parents ADD COLUMN mother_nationality INTEGER REFERENCES countries(id)');
}
if (!parentColumns.has('mother_birth_date')) {
  sqliteDb.exec('ALTER TABLE parents ADD COLUMN mother_birth_date TEXT');
}

// Make birth_date, job, and address optional in existing databases by rebuilding the table
const parentsTableSql = (
  sqliteDb
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'parents'")
    .get() as { sql: string } | undefined
)?.sql;
if (
  parentsTableSql &&
  /\b(birth_date|job|address) TEXT NOT NULL\b/.test(parentsTableSql)
) {
  sqliteDb.pragma('foreign_keys = OFF');
  sqliteDb.transaction(() => {
    sqliteDb.exec(`
      CREATE TABLE parents_optional (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        nationality INTEGER NOT NULL,
        birth_date TEXT,
        national_id TEXT NOT NULL UNIQUE,
        mobile_no TEXT NOT NULL,
        job TEXT,
        address TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        mother_name TEXT,
        mother_mobile_no TEXT,
        mother_nationality INTEGER REFERENCES countries(id),
        mother_birth_date TEXT,
        FOREIGN KEY (nationality) REFERENCES countries(id)
      );
    `);
    sqliteDb.exec(`
      INSERT INTO parents_optional
      SELECT id, name, nationality, birth_date, national_id, mobile_no, job, address,
             status, mother_name, mother_mobile_no, mother_nationality, mother_birth_date
      FROM parents;
    `);
    sqliteDb.exec('DROP TABLE parents;');
    sqliteDb.exec('ALTER TABLE parents_optional RENAME TO parents;');
  })();
  sqliteDb.pragma('foreign_keys = ON');
}

if (!columnNames('parents').includes('email')) {
  sqliteDb.exec('ALTER TABLE parents ADD COLUMN email TEXT');
}

sqliteDb.exec(STUDENTS_TABLE_SQL);
sqliteDb.exec(STUDY_YEARS_TABLE_SQL);
sqliteDb.exec(REGISTRATION_TABLE_SQL);

// Rename legacy misspelled column in existing databases
const studyYearColumns = new Set(columnNames('study_years'));
if (studyYearColumns.has('first_semster_date') && !studyYearColumns.has('first_semester_date')) {
  sqliteDb.exec('ALTER TABLE study_years RENAME COLUMN first_semster_date TO first_semester_date');
}

// Add required school_id referencing schools(id) to existing databases
if (
  !columnNames('study_years').includes('setting_id') &&
  !columnNames('study_years').includes('school_id')
) {
  const defaultSetting = sqliteDb
    .prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1')
    .get() as { id: number };

  sqliteDb.pragma('foreign_keys = OFF');
  sqliteDb.transaction(() => {
    sqliteDb.exec(`
      CREATE TABLE study_years_with_setting (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        year_no INTEGER NOT NULL,
        name TEXT NOT NULL,
        first_semester_date TEXT NOT NULL,
        second_semester_date TEXT NOT NULL,
        setting_id INTEGER NOT NULL REFERENCES schools(id)
      );
    `);
    sqliteDb.exec(`
      INSERT INTO study_years_with_setting
      SELECT id, year_no, name, first_semester_date, second_semester_date, ${defaultSetting.id}
      FROM study_years;
    `);
    sqliteDb.exec('DROP TABLE study_years;');
    sqliteDb.exec('ALTER TABLE study_years_with_setting RENAME TO study_years;');
  })();
  sqliteDb.pragma('foreign_keys = ON');
}

// Drop the legacy UNIQUE/CHECK constraint on year_no in existing databases
const studyYearsTableSqlNow = (
  sqliteDb
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'study_years'")
    .get() as { sql: string } | undefined
)?.sql;
if (studyYearsTableSqlNow && /UNIQUE CHECK \(year_no > 0\)/.test(studyYearsTableSqlNow)) {
  sqliteDb.pragma('foreign_keys = OFF');
  sqliteDb.transaction(() => {
    sqliteDb.exec(`
      CREATE TABLE study_years_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        year_no INTEGER NOT NULL,
        name TEXT NOT NULL,
        first_semester_date TEXT NOT NULL,
        second_semester_date TEXT NOT NULL,
        setting_id INTEGER NOT NULL REFERENCES schools(id)
      );
    `);
    sqliteDb.exec(`
      INSERT INTO study_years_new
      SELECT id, year_no, name, first_semester_date, second_semester_date, setting_id
      FROM study_years;
    `);
    sqliteDb.exec('DROP TABLE study_years;');
    sqliteDb.exec('ALTER TABLE study_years_new RENAME TO study_years;');
  })();
  sqliteDb.pragma('foreign_keys = ON');
}

const studyYearsTableSql = (
  sqliteDb
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'study_years'")
    .get() as { sql: string } | undefined
)?.sql;
if (
  !studyYearsTableSql ||
  !/UNIQUE\s*\(\s*(?:setting_id|school_id)\s*,\s*year_no\s*\)/i.test(studyYearsTableSql)
) {
  sqliteDb.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS study_years_setting_id_year_no_unique
    ON study_years (setting_id, year_no)
  `);
}

// Add required code column to existing classes tables
if (!columnNames('classes').includes('code')) {
  sqliteDb.pragma('foreign_keys = OFF');
  sqliteDb.transaction(() => {
    sqliteDb.exec(`
      CREATE TABLE classes_with_code (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        code INTEGER NOT NULL,
        stage TEXT NOT NULL DEFAULT 'primary',
        setting_id INTEGER NOT NULL REFERENCES schools(id)
      );
    `);
    sqliteDb.exec(`
      INSERT INTO classes_with_code (id, name, code, stage, setting_id)
      SELECT id, name, ROW_NUMBER() OVER (ORDER BY id), stage, setting_id FROM classes;
    `);
    sqliteDb.exec('DROP TABLE classes;');
    sqliteDb.exec('ALTER TABLE classes_with_code RENAME TO classes;');
  })();
  sqliteDb.pragma('foreign_keys = ON');
}

// Rename legacy settings_id column in classes to setting_id
if (columnNames('classes').includes('settings_id') && !columnNames('classes').includes('setting_id')) {
  sqliteDb.exec('ALTER TABLE classes RENAME COLUMN settings_id TO setting_id');
}

// Add stage column to classes if missing (migration for existing databases)
if (tableExists('classes') && !columnNames('classes').includes('stage')) {
  sqliteDb.exec("ALTER TABLE classes ADD COLUMN stage TEXT NOT NULL DEFAULT 'primary'");
}

// Add required school_id referencing schools(id) to existing classes tables
if (!columnNames('classes').includes('setting_id') && !columnNames('classes').includes('school_id')) {
  const defaultSetting = sqliteDb
    .prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1')
    .get() as { id: number };

  sqliteDb.pragma('foreign_keys = OFF');
  sqliteDb.transaction(() => {
    sqliteDb.exec(`
      CREATE TABLE classes_with_setting (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        code INTEGER NOT NULL,
        stage TEXT NOT NULL DEFAULT 'primary',
        setting_id INTEGER NOT NULL REFERENCES schools(id)
      );
    `);
    sqliteDb.exec(`
      INSERT INTO classes_with_setting
      SELECT id, name, ROW_NUMBER() OVER (ORDER BY id), stage, ${defaultSetting.id} FROM classes;
    `);
    sqliteDb.exec('DROP TABLE classes;');
    sqliteDb.exec('ALTER TABLE classes_with_setting RENAME TO classes;');
  })();
  sqliteDb.pragma('foreign_keys = ON');
}

const classesTableSql = (
  sqliteDb
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'classes'")
    .get() as { sql: string } | undefined
)?.sql;
if (!classesTableSql || !/UNIQUE\s*\(\s*(?:setting_id|school_id)\s*,\s*code\s*\)/i.test(classesTableSql)) {
  sqliteDb.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS classes_setting_id_code_unique
    ON classes (setting_id, code)
  `);
}

sqliteDb.exec(SUBJECTS_TABLE_SQL);

if (!columnNames('subjects').includes('subject_type')) {
  sqliteDb.exec(
    "ALTER TABLE subjects ADD COLUMN subject_type TEXT NOT NULL DEFAULT 'single' CHECK (subject_type IN ('single', 'group'))",
  );
}
sqliteDb.exec(SUBJECT_DETAILS_TABLE_SQL);
sqliteDb.exec(CLASS_SUBJECTS_TABLE_SQL);

// Rename legacy setting_id column to school_id in study_years, classes, and subjects
for (const table of ['study_years', 'classes', 'subjects']) {
  if (columnNames(table).includes('setting_id') && !columnNames(table).includes('school_id')) {
    sqliteDb.exec(`ALTER TABLE ${table} RENAME COLUMN setting_id TO school_id`);
  }
}

// Seed default countries if the table is empty
const existingCountryCount = sqliteDb
  .prepare('SELECT COUNT(*) as count FROM countries')
  .get() as { count: number };
if (existingCountryCount.count === 0) {
  const insertCountry = sqliteDb.prepare(
    'INSERT INTO countries (name, phone_code) VALUES (?, ?)',
  );
  const countries = [
    { name: 'السعودية', phone_code: '+966' },
    { name: 'مصر', phone_code: '+20' },
    { name: 'الإمارات', phone_code: '+971' },
    { name: 'الكويت', phone_code: '+965' },
    { name: 'الولايات المتحدة', phone_code: '+1' },
  ];
  for (const row of countries) {
    insertCountry.run(row.name, row.phone_code);
  }
}

if (columnNames('users').includes('last_active')) {
  sqliteDb.exec('ALTER TABLE users DROP COLUMN last_active;');
}

if (columnNames('users').includes('expire_date')) {
  sqliteDb.exec('ALTER TABLE users DROP COLUMN expire_date;');
}

// Seed default auth user if missing
const existingAdmin = sqliteDb.prepare('SELECT id FROM users WHERE username = ?').get('admin');
if (!existingAdmin) {
  const hash = bcrypt.hashSync('password123', 10);
  sqliteDb
    .prepare(
      `INSERT INTO users (username, password_hash, role, status)
       VALUES (?, ?, ?, ?)`,
    )
    .run('admin', hash, 'system_admin', 'active');
}

// Seed default directory-style users only for a brand-new database
const userCount = sqliteDb.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
const hasSeedUsers = Boolean(
  sqliteDb.prepare("SELECT id FROM users WHERE username = 'ahmed.mohamed@example.com'").get(),
);
if (!hadDirectoryUsers && !hadUsers && userCount.count > 0 && !hasSeedUsers) {
  const seedUsers = [
    { username: 'ahmed.mohamed@example.com', role: 'system_admin', status: 'active' },
    { username: 'sara.ali@example.com', role: 'manager', status: 'active' },
    { username: 'khaled.hassan@example.com', role: 'editor', status: 'active' },
    { username: 'maryam.ibrahim@example.com', role: 'viewer', status: 'suspended' },
    { username: 'yousef.abdullah@example.com', role: 'editor', status: 'active' },
    { username: 'nour.sami@example.com', role: 'viewer', status: 'active' },
    { username: 'layla.mahmoud@example.com', role: 'manager', status: 'active' },
    { username: 'omar.fouad@example.com', role: 'editor', status: 'suspended' },
    { username: 'huda.mostafa@example.com', role: 'viewer', status: 'active' },
  ];

  const insert = sqliteDb.prepare(`
    INSERT INTO users (username, password_hash, role, status)
    VALUES (@username, NULL, @role, @status)
  `);
  const insertMany = sqliteDb.transaction((rows: typeof seedUsers) => {
    for (const row of rows) insert.run(row);
  });
  insertMany(seedUsers);
}

// Normalize any legacy Arabic role/status values persisted in the database
const ROLE_TRANSLATIONS: Record<string, string> = {
  'مدير النظام': 'system_admin',
  'مدير': 'manager',
  'محرر': 'editor',
  'مشاهد': 'viewer',
};

const STATUS_TRANSLATIONS: Record<string, string> = {
  'نشط': 'active',
  'موقوف': 'suspended',
};

const normalizeEnums = sqliteDb.transaction(() => {
  const updateRole = sqliteDb.prepare('UPDATE users SET role = ? WHERE role = ?');
  for (const [arabic, english] of Object.entries(ROLE_TRANSLATIONS)) {
    updateRole.run(english, arabic);
  }

  const updateStatus = sqliteDb.prepare('UPDATE users SET status = ? WHERE status = ?');
  for (const [arabic, english] of Object.entries(STATUS_TRANSLATIONS)) {
    updateStatus.run(english, arabic);
  }
});

normalizeEnums();
