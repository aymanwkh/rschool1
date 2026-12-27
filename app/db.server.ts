import Database from 'better-sqlite3';
import { Kysely, SqliteDialect, type Generated } from 'kysely';
import bcrypt from 'bcryptjs';

export interface UserTable {
  id: Generated<number>;
  name: string;
  email: string;
  username: string;
  password_hash: string | null;
  role: string;
  status: string;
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
  stage: ClassStage;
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
}

export interface RegistrationTable {
  id: Generated<number>;
  student_id: number;
  study_year: number;
  class_id: number;
  entry_date: Generated<string>;
}

export interface DatabaseSchema {
  users: UserTable;
  countries: CountryTable;
  classes: ClassTable;
  departments: DepartmentTable;
  parents: ParentTable;
  students: StudentTable;
  study_years: StudyYearTable;
  registration: RegistrationTable;
}

const sqliteDb = new Database('app.db');
sqliteDb.pragma('foreign_keys = ON');

export const db = new Kysely<DatabaseSchema>({
  dialect: new SqliteDialect({ database: sqliteDb }),
});

const USERS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'viewer',
    status TEXT NOT NULL DEFAULT 'active'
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
    stage TEXT NOT NULL DEFAULT 'primary'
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
    year_no INTEGER NOT NULL UNIQUE CHECK (year_no > 0),
    name TEXT NOT NULL,
    first_semester_date TEXT NOT NULL,
    second_semester_date TEXT NOT NULL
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
  hadUsers && existingUserColumns.includes('name') && existingUserColumns.includes('email');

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
        status TEXT NOT NULL DEFAULT 'active'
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
sqliteDb.exec(CLASSES_TABLE_SQL);
sqliteDb.exec(DEPARTMENTS_TABLE_SQL);
sqliteDb.exec(PARENTS_TABLE_SQL);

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

// Add stage column to classes if missing (migration for existing databases)
if (tableExists('classes') && !columnNames('classes').includes('stage')) {
  sqliteDb.exec("ALTER TABLE classes ADD COLUMN stage TEXT NOT NULL DEFAULT 'primary'");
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
    insertCountry.run(row);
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
      `INSERT INTO users (name, email, username, password_hash, role, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run('مدير النظام', 'admin@example.com', 'admin', hash, 'system_admin', 'active');
}

// Seed default directory-style users only for a brand-new database
const userCount = sqliteDb.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
const hasSeedUsers = Boolean(
  sqliteDb.prepare("SELECT id FROM users WHERE email = 'ahmed.mohamed@example.com'").get(),
);
if (!hadDirectoryUsers && !hadUsers && userCount.count > 0 && !hasSeedUsers) {
  const seedUsers = [
    { name: 'أحمد محمد', email: 'ahmed.mohamed@example.com', role: 'system_admin', status: 'active' },
    { name: 'سارة علي', email: 'sara.ali@example.com', role: 'manager', status: 'active' },
    { name: 'خالد حسن', email: 'khaled.hassan@example.com', role: 'editor', status: 'active' },
    { name: 'مريم إبراهيم', email: 'maryam.ibrahim@example.com', role: 'viewer', status: 'suspended' },
    { name: 'يوسف عبدالله', email: 'yousef.abdullah@example.com', role: 'editor', status: 'active' },
    { name: 'نور الدين سامي', email: 'nour.sami@example.com', role: 'viewer', status: 'active' },
    { name: 'ليلى محمود', email: 'layla.mahmoud@example.com', role: 'manager', status: 'active' },
    { name: 'عمر فؤاد', email: 'omar.fouad@example.com', role: 'editor', status: 'suspended' },
    { name: 'هدى مصطفى', email: 'huda.mostafa@example.com', role: 'viewer', status: 'active' },
  ];

  const insert = sqliteDb.prepare(`
    INSERT INTO users (name, email, username, password_hash, role, status)
    VALUES (@name, @email, @email, NULL, @role, @status)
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
