# CertiFlow

CertiFlow is a hackathon implementation of a certificate issuance and public verification workflow.

## Stack

- Backend: Node.js, Express, Mongoose/MongoDB
- Frontend: React and Vite
- Background jobs: in-memory application queue manager
- WhatsApp delivery: mock service only (no external WhatsApp integration)
- Tests: Node test runner with `mongodb-memory-server`

## Folder structure

```text
backend/
  index.js
  src/
    auth/
    models/
    routes/
    services/
    store/
    queues/
    events/
  tests/
frontend/
  src/
    components/
    pages/
    App.jsx
docker-compose.yml
```

## Setup

Prerequisites: Node.js 20.19+ or 22.12+ and npm 9+.

```bash
cp .env.example .env
npm run setup
npm run dev
```

`npm run dev` starts both the backend at `http://localhost:3000` and frontend at `http://localhost:5173`. MongoDB must be available at `MONGODB_URI`.

Docker Compose provides MongoDB and the API:

```bash
cp .env.example .env
docker compose up -d
```

## Environment

Backend root variables:

- `MONGODB_URI`: MongoDB connection string.
- `JWT_SECRET`: JWT signing secret.
- `DEMO_PASSWORD`: shared password for demo personas.
- `PORT`: backend port (default `3000`).
- `NODE_ENV`: runtime environment.
- `MONGO_ROOT_USERNAME` / `MONGO_ROOT_PASSWORD`: Docker MongoDB root credentials.

Frontend variables belong in `frontend/.env`:

- `VITE_API_URL`
- `VITE_DEMO_MODE`
- `VITE_DEMO_PASSWORD`

## CSV format

Candidate CSV uploads use these exact headers:

```text
full_name,phone,email,national_id,dob,marks_percentage,grade
```

The template is at `backend/src/templates/candidate_template.csv`.

## Tests and checks

```bash
npm test
npm --prefix frontend run lint
npm --prefix frontend run build
```

Backend tests use `mongodb-memory-server` and do not require a local MongoDB instance.

## Demo personas

Demo users include training centre, district officer, quality team, State Office, and public personas. The default demo password is `Certiflow@2026`.

## Current limitations

- The job queue is in-memory and resets when the backend process restarts.
- WhatsApp delivery is mocked; no external provider is contacted.
- The login limiter is in-memory.
- Certificate PDFs are stored in local application storage.
