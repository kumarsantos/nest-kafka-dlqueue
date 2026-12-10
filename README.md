# nest-kafka

A NestJS + Kafka microservices playground, managed as an [Nx](https://nx.dev) monorepo. It demonstrates an HTTP API gateway that publishes events to Kafka, and a notification microservice that consumes those events.

## Architecture

```
┌──────────────┐        GET /api/create-user        ┌──────────────────┐
│   Client     │ ─────────────────────────────────▶ │   api-gateway     │
└──────────────┘                                    │  (HTTP, :3000)    │
                                                    └────────┬─────────┘
                                                             │ emit("user-created")
                                                             ▼
                                                    ┌──────────────────┐
                                                    │   Kafka broker    │
                                                    │    (:9092)        │
                                                    └────────┬─────────┘
                                                             │ @EventPattern("user-created")
                                                             ▼
                                                    ┌──────────────────┐
                                                    │ notification-     │
                                                    │ service           │
                                                    └──────────────────┘
```

### Projects

| Project | Type | Description |
| --- | --- | --- |
| `api-gateway` | NestJS HTTP app | Exposes `GET /api/create-user`, publishes a `user-created` event to Kafka. Runs on port `3000` (override with `PORT`). |
| `notification-service` | NestJS microservice | Kafka consumer subscribed to the `user-created` event. Uses consumer group `notification-group`. |
| `api-gateway-e2e` | E2E tests | End-to-end tests for the gateway. |
| `notification-service-e2e` | E2E tests | End-to-end tests for the notification service. |

## Current implementation

- **api-gateway** (`api-gateway/src`)
  - `app.module.ts` registers a `ClientKafka` named `KAFKA_SERVICE` with `clientId: api-gateway`, brokers `localhost:9092`, and consumer group `api-gateway-group`.
  - `app.controller.ts` exposes `GET /api/create-user`, which emits the `user-created` event and responds with a success payload.
- **notification-service** (`notification-service/src`)
  - `main.ts` boots a Nest microservice over `Transport.KAFKA` (`clientId: notification-consumer`, consumer group `notification-group`, `fromBeginning: true`).
  - `app.controller.ts` handles the `user-created` event with `@EventPattern` and logs the received payload.

## Tech stack

- [Nx](https://nx.dev) 24 monorepo tooling
- [NestJS](https://nestjs.com) 12 (HTTP + microservices)
- [KafkaJS](https://kafka.js.org) via `@nestjs/microservices`
- Apache Kafka 3.9 (Docker)
- Jest for unit/e2e tests

## Prerequisites

- Node.js (see `package.json` / `@types/node`; Node 20+ recommended)
- npm (workspace uses `npm@11`)
- Docker (for the Kafka broker)

## Getting started

### 1. Install dependencies

```sh
npm install
```

### 2. Start Kafka

```sh
docker compose up -d
```

This launches a single-node Kafka broker (KRaft mode) reachable at `localhost:9092`.

### 3. Run the services

Run each service in its own terminal:

```sh
# Terminal 1 — HTTP API gateway (http://localhost:3000)
npx nx serve api-gateway

# Terminal 2 — Kafka notification consumer
npx nx serve notification-service
```

Or run both at once:

```sh
npx nx run-many -t serve -p api-gateway notification-service
```

### 4. Trigger an event

```sh
curl http://localhost:3000/api/create-user
```

The gateway publishes `user-created` to Kafka, and `notification-service` logs:

```
Event Received { id: 1, name: 'Santosh KUmar Sah', email: 'Ssah5803@gmail.com' }
```

## Common commands

```sh
npx nx serve api-gateway            # run gateway in watch mode
npx nx serve notification-service   # run notification service
npx nx build api-gateway            # production build
npx nx build notification-service
npx nx test api-gateway             # unit tests
npx nx test notification-service
npx nx run-many -t build            # build everything
npx nx run-many -t test             # test everything
npx nx graph                        # visualize the project graph
npx nx affected -t lint test build  # only run tasks affected by changes
```

## Configuration

Service settings are currently hardcoded:

- **Kafka broker:** `localhost:9092` (see `api-gateway/src/app/app.module.ts` and `notification-service/src/main.ts`)
- **Gateway port:** `process.env.PORT` or `3000`
- **Global route prefix:** `api`

To point at a different broker (e.g. a remote cluster), update the `brokers` array in both services or wire them to environment variables.

## Stopping services

```sh
docker compose down
```
