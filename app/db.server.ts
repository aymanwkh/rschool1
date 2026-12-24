import Database from 'better-sqlite3';
import { Kysely, SqliteDialect, type Generated } from 'kysely';
import bcrypt from 'bcryptjs';

export interface UserTable {
  id: Generated<number>;
  username: string;
  password_hash: string;
}

export interface DirectoryUserTable {
  id: Generated<number>;
  name: string;
  email: string;
  role: string;
  status: string;
  last_active: string;
  expire_date: string | null;
}

export interface DatabaseSchema {
  users: UserTable;
  directory_users: DirectoryUserTable;
}

const sqliteDb = new Database('app.db');

export const db = new Kysely<DatabaseSchema>({
  dialect: new SqliteDialect({ database: sqliteDb }),
});

// Initialize tables and seed default data
sqliteDb.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS directory_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'نشط',
    last_active TEXT NOT NULL DEFAULT 'الآن',
    expire_date TEXT
  );
`);

const existingUser = sqliteDb.prepare('SELECT id FROM users WHERE username = ?').get('admin');
if (!existingUser) {
  const hash = bcrypt.hashSync('password123', 10);
  sqliteDb.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('admin', hash);
}

const directoryUserCount = sqliteDb.prepare('SELECT COUNT(*) as count FROM directory_users').get() as { count: number };
if (directoryUserCount.count === 0) {
  const seedUsers = [
    { name: 'أحمد محمد', email: 'ahmed.mohamed@example.com', role: 'مدير النظام', status: 'نشط', last_active: 'الآن', expire_date: null },
    { name: 'سارة علي', email: 'sara.ali@example.com', role: 'مدير', status: 'نشط', last_active: 'منذ 12 دقيقة', expire_date: null },
    { name: 'خالد حسن', email: 'khaled.hassan@example.com', role: 'محرر', status: 'نشط', last_active: 'منذ ساعة', expire_date: null },
    { name: 'مريم إبراهيم', email: 'maryam.ibrahim@example.com', role: 'مشاهد', status: 'موقوف', last_active: 'منذ يومين', expire_date: null },
    { name: 'يوسف عبدالله', email: 'yousef.abdullah@example.com', role: 'محرر', status: 'نشط', last_active: 'منذ 3 ساعات', expire_date: null },
    { name: 'نور الدين سامي', email: 'nour.sami@example.com', role: 'مشاهد', status: 'نشط', last_active: 'أمس', expire_date: null },
    { name: 'ليلى محمود', email: 'layla.mahmoud@example.com', role: 'مدير', status: 'نشط', last_active: 'منذ 5 ساعات', expire_date: null },
    { name: 'عمر فؤاد', email: 'omar.fouad@example.com', role: 'محرر', status: 'موقوف', last_active: 'منذ أسبوع', expire_date: null },
    { name: 'هدى مصطفى', email: 'huda.mostafa@example.com', role: 'مشاهد', status: 'نشط', last_active: 'منذ 20 دقيقة', expire_date: null },
  ];

  const insert = sqliteDb.prepare(
    'INSERT INTO directory_users (name, email, role, status, last_active, expire_date) VALUES (@name, @email, @role, @status, @last_active, @expire_date)',
  );
  const insertMany = sqliteDb.transaction((rows: typeof seedUsers) => {
    for (const row of rows) insert.run(row);
  });
  insertMany(seedUsers);
}
