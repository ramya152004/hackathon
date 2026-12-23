# Local setup

## Prerequisites

- Node.js 20.19+ or 22.12+
- npm 9 or newer
- MongoDB for native runs, or Docker with Compose

## Native development

Copy the root environment template:

```bash
cp .env.example .env
npm run setup
npm run dev
```

`npm run dev` starts the backend and frontend together. The backend reads `MONGODB_URI` from the root `.env`; the frontend uses `frontend/.env` and `frontend/.env.example`.

For a frontend-only setup:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Docker Compose

Set the placeholders in `.env` and run:

```bash
cp .env.example .env
docker compose up -d
docker compose ps
```

Local Node.js and Docker Compose use different MongoDB hosts:

- Native backend: `MONGODB_URI=mongodb://localhost:27017/certiflow`
- API container: Compose constructs `mongodb://<MONGO_ROOT_USERNAME>:<MONGO_ROOT_PASSWORD>@db:27017/certiflow?authSource=admin`

`MONGO_ROOT_USERNAME` and `MONGO_ROOT_PASSWORD` initialize MongoDB's Docker root user and must be URL-encoded if they contain reserved URI characters.

## Environment variables

Root `.env`:

```text
PORT=3000
NODE_ENV=development
JWT_SECRET=<secret>
MONGODB_URI=mongodb://localhost:27017/certiflow
MONGO_ROOT_USERNAME=<docker-root-user>
MONGO_ROOT_PASSWORD=<docker-root-password>
DEMO_PASSWORD=Certiflow@2026
```

Frontend `frontend/.env`:

```text
VITE_API_URL=http://localhost:3000
VITE_DEMO_MODE=true
VITE_DEMO_PASSWORD=Certiflow@2026
```

## CSV

Uploads require:

```text
full_name,phone,email,national_id,dob,marks_percentage,grade
```

See `backend/src/templates/candidate_template.csv`.

## Tests and checks

Backend tests start an ephemeral MongoDB:

```bash
npm test
```

Frontend:

```bash
npm --prefix frontend run lint
npm --prefix frontend run build
```
