import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { Client } from 'pg';

loadDotenv();

const databaseUrl = process.env.DATABASE_URL;

if (databaseUrl === undefined || databaseUrl.length === 0) {
  throw new Error('DATABASE_URL is required');
}

const reset = process.argv.includes('--reset');

const generateSql = (): string => {
  const command = process.execPath;
  const prismaCli = path.join(process.cwd(), 'node_modules', 'prisma', 'build', 'index.js');
  return execFileSync(
    command,
    [
      prismaCli,
      'migrate',
      'diff',
      '--from-empty',
      '--to-schema-datamodel',
      'prisma/schema.prisma',
      '--script',
    ],
    { encoding: 'utf8' },
  );
};

const main = async (): Promise<void> => {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    const existing = await client.query<{ table_name: string }>(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);

    if (existing.rowCount !== null && existing.rowCount > 0) {
      if (!reset) {
        const names = existing.rows.map((row) => row.table_name).join(', ');
        throw new Error(
          `Database already has tables (${names}). Run npm.cmd run db:reset to recreate it.`,
        );
      }

      await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    }

    const sql = generateSql();
    await client.query(sql);
    console.log('Database schema applied');
  } finally {
    await client.end();
  }
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
