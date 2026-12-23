import Database from 'better-sqlite3';
import { Kysely, SqliteDialect, type Generated } from 'kysely';
import bcrypt from 'bcryptjs';

export type UserRole = 'super_admin' | 'admin' | 'editor' | 'viewer';
export type UserStatus = 'active' | 'suspended';

export interface UserTable {
  id: Generated<number>;
  username: Generated<string | null>;
  password_hash: Generated<string | null>;
  name: Generated<string | null>;
  email: Generated<string | null>;
  role: Generated<UserRole | null>;
  status: Generated<UserStatus | null>;
  birth_date: Generated<string | null>;
}

export interface DatabaseSchema {
  users: UserTable;
}

const sqliteDb = new Database('app.db');

export const db = new Kysely<DatabaseSchema>({
  dialect: new SqliteDialect({ database: sqliteDb }),
});

const createUsersTableSql = (tableName: string) => `
  CREATE TABLE IF NOT EXISTS ${tableName} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password_hash TEXT,
    name TEXT,
    email TEXT UNIQUE COLLATE NOCASE,
    role TEXT CHECK (role IS NULL OR role IN ('super_admin', 'admin', 'editor', 'viewer')),
    status TEXT DEFAULT 'active' CHECK (status IS NULL OR status IN ('active', 'suspended')),
    birth_date TEXT,
    CHECK (
      (username IS NULL AND password_hash IS NULL) OR
      (username IS NOT NULL AND password_hash IS NOT NULL)
    )
  );
`;
const dropTableSql = (tableName: string) => `DROP TABLE IF EXISTS ${tableName};`;
sqliteDb.exec(createUsersTableSql('users'));
sqliteDb.exec('CREATE TABLE IF NOT EXISTS app_migrations (name TEXT PRIMARY KEY)');

const userColumns = sqliteDb.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userColumns.some((column) => column.name === 'birth_date')) {
  sqliteDb.exec('ALTER TABLE users ADD COLUMN birth_date TEXT');
}

const existingUser = sqliteDb.prepare('SELECT id FROM users WHERE username = ?').get('admin');
if (!existingUser) {
  const hash = bcrypt.hashSync('password123', 10);
  sqliteDb.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('admin', hash);
}

