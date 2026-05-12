import { Client } from 'pg';

const maintenanceUrl = 'postgresql://postgres@localhost:5433/postgres';
const databaseName = 'school_mngt_system';

const main = async (): Promise<void> => {
  const client = new Client({ connectionString: maintenanceUrl });
  await client.connect();

  try {
    const existing = await client.query<{ exists: number }>(
      'SELECT 1 AS exists FROM pg_database WHERE datname = $1',
      [databaseName],
    );

    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE ${databaseName}`);
      console.log(`Created database ${databaseName}`);
      return;
    }

    console.log(`Database ${databaseName} already exists`);
  } finally {
    await client.end();
  }
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
