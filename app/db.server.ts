import Database from 'better-sqlite3';
import { Kysely, SqliteDialect, type Generated } from 'kysely';
import bcrypt from 'bcryptjs';

export interface UserTable {
  id: Generated<number>;
  username: string;
  password_hash: string;
}

export interface DatabaseSchema {
  users: UserTable;
}

const sqliteDb = new Database('app.db');

export const db = new Kysely<DatabaseSchema>({
  dialect: new SqliteDialect({ database: sqliteDb }),
});

// Initialize table and seed a test user
sqliteDb.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
  )
`);

const existingUser = sqliteDb.prepare('SELECT id FROM users WHERE username = ?').get('admin');
if (!existingUser) {
  const hash = bcrypt.hashSync('password123', 10);
  sqliteDb.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('admin', hash);
}
