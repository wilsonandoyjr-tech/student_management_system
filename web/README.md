# School Management System

This workspace is split into an API server and a browser client.

Edit the TypeScript source files in `api/src` and `web/src`. The `dist`
folders are generated build output and are ignored.

## API

```bash
cd api
cp .env.example .env
npm install
npm run prisma:generate
npm run db:setup
npm run dev
```

The API listens on `http://localhost:3000`.

The app uses PostgreSQL through Prisma. `DATABASE_URL` must be a PostgreSQL
connection string such as `postgresql://...`; Neon HTTPS REST endpoints are not
valid for this API.

This project can use a local PostgreSQL server on port `5433`.

Initialize it once from the project root:

```bash
"C:\Program Files\PostgreSQL\17\bin\initdb.exe" -D ".postgres-data" -U postgres --auth=trust --encoding=UTF8
```

Start it when you work on the app:

```bash
"C:\Program Files\PostgreSQL\17\bin\postgres.exe" -D ".postgres-data" -p 5433
```

Or start PostgreSQL with Docker from the project root:

```bash
docker compose up -d postgres
```

The seed creates required roles and a default admin:

- email: `admin@example.com`
- password: `ChangeMe123!`

## Web

```bash
cd web
npm install
npm run dev
```

The web app listens on `http://localhost:5173`.

Open `http://localhost:5173/register` to create a student account, then sign in
at `http://localhost:5173/login`.
