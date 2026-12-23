import Database from 'better-sqlite3';
import { Kysely, SqliteDialect, type Generated } from 'kysely';
import bcrypt from 'bcryptjs';

export type DirectoryUserRole = 'super_admin' | 'admin' | 'editor' | 'viewer';
export type DirectoryUserStatus = 'active' | 'suspended';

export interface UserTable {
  id: Generated<number>;
  username: Generated<string | null>;
  password_hash: Generated<string | null>;
  name: Generated<string | null>;
  email: Generated<string | null>;
  role: Generated<DirectoryUserRole | null>;
  status: Generated<DirectoryUserStatus | null>;
}

export interface DatabaseSchema {
  users: UserTable;
}

const sqliteDb = new Database('app.db');

export const db = new Kysely<DatabaseSchema>({
  dialect: new SqliteDialect({ database: sqliteDb }),
});

const createUsersTableSql = (tableName: string) => `
  CREATE TABLE ${tableName} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password_hash TEXT,
    name TEXT,
    email TEXT UNIQUE COLLATE NOCASE,
    role TEXT CHECK (role IS NULL OR role IN ('super_admin', 'admin', 'editor', 'viewer')),
    status TEXT DEFAULT 'active' CHECK (status IS NULL OR status IN ('active', 'suspended')),
    CHECK (
      (username IS NULL AND password_hash IS NULL) OR
      (username IS NOT NULL AND password_hash IS NOT NULL)
    )
  );
`;

sqliteDb.exec('CREATE TABLE IF NOT EXISTS app_migrations (name TEXT PRIMARY KEY)');

const userColumns = sqliteDb.pragma('table_info(users)') as Array<{ name: string }>;
const hasDirectoryUsersTable = Boolean(
  sqliteDb.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get('directory_users'),
);
const userValueMigrationName = 'english-directory-user-values';
const hasEnglishUserValues = Boolean(
  sqliteDb.prepare('SELECT name FROM app_migrations WHERE name = ?').get(userValueMigrationName),
);
const removeLastActiveMigrationName = 'remove-user-last-active';
const hasRemovedLastActive = Boolean(
  sqliteDb.prepare('SELECT name FROM app_migrations WHERE name = ?').get(removeLastActiveMigrationName),
);
const hasMergedUserSchema = ['name', 'email', 'role', 'status']
  .every((column) => userColumns.some((userColumn) => userColumn.name === column));

if (!userColumns.length) {
  sqliteDb.exec(createUsersTableSql('users'));
  sqliteDb.prepare('INSERT INTO app_migrations (name) VALUES (?)').run(userValueMigrationName);
  sqliteDb.prepare('INSERT INTO app_migrations (name) VALUES (?)').run(removeLastActiveMigrationName);
} else if (!hasMergedUserSchema || !hasEnglishUserValues || !hasRemovedLastActive) {
  const migrateUsers = sqliteDb.transaction(() => {
    sqliteDb.exec(createUsersTableSql('users_merged'));
    if (hasMergedUserSchema) {
      sqliteDb.exec(`
        INSERT INTO users_merged (id, username, password_hash, name, email, role, status)
        SELECT
          id,
          username,
          password_hash,
          name,
          email,
          CASE role
            WHEN 'مدير النظام' THEN 'super_admin'
            WHEN 'مدير' THEN 'admin'
            WHEN 'محرر' THEN 'editor'
            WHEN 'مشاهد' THEN 'viewer'
            ELSE role
          END,
          CASE status
            WHEN 'نشط' THEN 'active'
            WHEN 'موقوف' THEN 'suspended'
            ELSE status
          END
        FROM users;
      `);
    } else {
      sqliteDb.exec(`
        INSERT INTO users_merged (id, username, password_hash)
        SELECT id, username, password_hash FROM users;
      `);
    }

    if (hasDirectoryUsersTable) {
      sqliteDb.exec(`
        INSERT INTO users_merged (name, email, role, status)
        SELECT
          name,
          email,
          CASE role
            WHEN 'مدير النظام' THEN 'super_admin'
            WHEN 'مدير' THEN 'admin'
            WHEN 'محرر' THEN 'editor'
            WHEN 'مشاهد' THEN 'viewer'
            ELSE role
          END,
          CASE status
            WHEN 'نشط' THEN 'active'
            WHEN 'موقوف' THEN 'suspended'
            ELSE status
          END
        FROM directory_users;
      `);
    }

    sqliteDb.exec('DROP TABLE users');
    sqliteDb.exec('ALTER TABLE users_merged RENAME TO users');
    if (hasDirectoryUsersTable) {
      sqliteDb.exec('DROP TABLE directory_users');
    }
    sqliteDb.prepare('INSERT INTO app_migrations (name) VALUES (?)').run(userValueMigrationName);
    sqliteDb.prepare('INSERT INTO app_migrations (name) VALUES (?)').run(removeLastActiveMigrationName);
  });
  migrateUsers();
} else if (hasDirectoryUsersTable) {
  const migrateDirectoryUsers = sqliteDb.transaction(() => {
    sqliteDb.exec(`
      INSERT INTO users (name, email, role, status)
      SELECT
        name,
        email,
        CASE role
          WHEN 'مدير النظام' THEN 'super_admin'
          WHEN 'مدير' THEN 'admin'
          WHEN 'محرر' THEN 'editor'
          WHEN 'مشاهد' THEN 'viewer'
          ELSE role
        END,
        CASE status
          WHEN 'نشط' THEN 'active'
          WHEN 'موقوف' THEN 'suspended'
          ELSE status
        END
      FROM directory_users;
    `);
    sqliteDb.exec('DROP TABLE directory_users');
    sqliteDb.prepare('INSERT OR IGNORE INTO app_migrations (name) VALUES (?)').run(userValueMigrationName);
    sqliteDb.prepare('INSERT OR IGNORE INTO app_migrations (name) VALUES (?)').run(removeLastActiveMigrationName);
  });
  migrateDirectoryUsers();
}

const existingUser = sqliteDb.prepare('SELECT id FROM users WHERE username = ?').get('admin');
if (!existingUser) {
  const hash = bcrypt.hashSync('password123', 10);
  sqliteDb.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('admin', hash);
}

const migrationName = 'seed-directory-users';
const hasDirectoryUserSeed = sqliteDb
  .prepare('SELECT name FROM app_migrations WHERE name = ?')
  .get(migrationName);

if (!hasDirectoryUserSeed) {
  const seedDirectoryUsers = sqliteDb.transaction(() => {
    const firstProfileUser = sqliteDb.prepare('SELECT id FROM users WHERE name IS NOT NULL LIMIT 1').get();
    if (!firstProfileUser) {
      const insertUser = sqliteDb.prepare(`
        INSERT INTO users (name, email, role, status)
        VALUES (?, ?, ?, ?)
      `);
      const initialUsers: Array<{
        name: string;
        email: string;
        role: DirectoryUserRole;
        status: DirectoryUserStatus;
      }> = [
        { name: 'أحمد محمد', email: 'ahmed.mohamed@example.com', role: 'super_admin', status: 'active' },
        { name: 'سارة علي', email: 'sara.ali@example.com', role: 'admin', status: 'active' },
        { name: 'خالد حسن', email: 'khaled.hassan@example.com', role: 'editor', status: 'active' },
        { name: 'مريم إبراهيم', email: 'maryam.ibrahim@example.com', role: 'viewer', status: 'suspended' },
        { name: 'يوسف عبدالله', email: 'yousef.abdullah@example.com', role: 'editor', status: 'active' },
        { name: 'نور الدين سامي', email: 'nour.sami@example.com', role: 'viewer', status: 'active' },
        { name: 'ليلى محمود', email: 'layla.mahmoud@example.com', role: 'admin', status: 'active' },
        { name: 'عمر فؤاد', email: 'omar.fouad@example.com', role: 'editor', status: 'suspended' },
        { name: 'هدى مصطفى', email: 'huda.mostafa@example.com', role: 'viewer', status: 'active' },
      ];

      for (const user of initialUsers) {
        insertUser.run(user.name, user.email, user.role, user.status);
      }
    }

    sqliteDb.prepare('INSERT INTO app_migrations (name) VALUES (?)').run(migrationName);
  });
  seedDirectoryUsers();
}
