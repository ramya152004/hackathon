# Deployment and current architecture

This repository is a local/hackathon implementation. The following describes code that is present, not production guarantees.

Runtime prerequisite: Node.js 20.19+ or 22.12+.

## Runtime components

- Express API on port `3000` by default
- MongoDB via Mongoose
- React/Vite frontend
- Local PDF/certificate file storage
- In-memory job queue and workers
- Mock WhatsApp delivery
- Public Server-Sent Events stream at `/api/public/events/live`

Docker Compose runs MongoDB and the API. It does not run a durable external queue or worker cluster.

## Docker Compose

Create a root `.env` and provide MongoDB root credentials:

```text
MONGO_ROOT_USERNAME=<root-user>
MONGO_ROOT_PASSWORD=<root-password>
JWT_SECRET=<secret>
DEMO_PASSWORD=<demo-password>
MONGODB_URI=<normally not used by Compose; Compose constructs it>
```

Compose starts MongoDB as `db` and constructs the API connection using the root variables and `authSource=admin`.

```bash
docker compose up -d
docker compose ps
```

## Current operational limits

- Job state, queue contents, delivery status, and worker state are memory-backed and are lost on API restart.
- WhatsApp delivery is simulated by `MockWhatsAppService`; it does not call an external WhatsApp provider.
- Login throttling counters are memory-backed.
- MongoDB is the source of truth for application records.
- Certificate PDFs use application-local storage.
- No external cloud object storage, presigned URL service, durable transactional outbox, external queue cluster, or database-trigger audit immutability is implemented in this repository.

## Environment

Required by the native API:

- `MONGODB_URI`
- `JWT_SECRET`
- `DEMO_PASSWORD`

Optional:

- `PORT` (defaults to `3000`)
- `NODE_ENV`

The Docker API URI is composed automatically by Compose. Root credentials are Docker/Compose variables, not credentials to hardcode in application source.

## Verification

```bash
npm test
npm --prefix frontend run lint
npm --prefix frontend run build
```
