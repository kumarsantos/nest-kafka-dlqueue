# nest-kafka

A NestJS + Kafka microservices playground, managed as an [Nx](https://nx.dev) monorepo. It demonstrates an HTTP API gateway that publishes events to Kafka, and a notification microservice that consumes those events and routes failures to a Dead Letter Queue (DLQ).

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
                                                    │ service           │  (processing fails)
                                                    └────────┬─────────┘
                                                             │ emit("user_created_dlq")
                                                             ▼
                                                    ┌──────────────────┐
                                                    │  Kafka broker    │
                                                    │  (DLQ topic)     │
                                                    └────────┬─────────┘
                                                             │ @EventPattern("user_created_dlq")
                                                             ▼
                                                    ┌──────────────────┐
                                                    │ notification-     │
                                                    │ service (DLQ)     │
                                                    └──────────────────┘
```

### Projects

| Project | Type | Description |
| --- | --- | --- |
| `api-gateway` | NestJS HTTP app | Exposes `GET /api/create-user`, publishes a `user-created` event to Kafka. Runs on port `3000` (override with `PORT`). |
| `notification-service` | NestJS microservice | Kafka consumer subscribed to `user-created`. On failure it publishes to the `user_created_dlq` topic and also consumes/handles DLQ events. Uses consumer group `notification-group`. |
| `api-gateway-e2e` | E2E tests | End-to-end tests for the gateway. |
| `notification-service-e2e` | E2E tests | End-to-end tests for the notification service. |

## Current implementation

- **api-gateway** (`api-gateway/src`)
  - `app.module.ts` registers a `ClientKafka` named `KAFKA_SERVICE` with `clientId: api-gateway`, brokers `localhost:9092`, and consumer group `api-gateway-group`.
  - `app.controller.ts` exposes `GET /api/create-user`, which emits the `user-created` event and responds with a success payload.
- **notification-service** (`notification-service/src`)
  - `main.ts` boots a Nest microservice over `Transport.KAFKA` (`clientId: notification-consumer`, consumer group `notification-group`, `fromBeginning: true`).
  - `app.module.ts` registers a `ClientKafka` named `KAFKA_SERVICE` (`clientId: notification-client`, producer using `LegacyPartitioner`) so the service can publish DLQ events itself.
  - `app.controller.ts` handles `user-created` with `@EventPattern`. Any error thrown while processing is caught and the original payload plus error details are emitted to the `user_created_dlq` topic.

## Dead Letter Queue (DLQ)

The notification service demonstrates a simple Dead Letter Queue pattern for events that fail processing:

1. `handleUserCreated` receives a `user-created` event inside a `try/catch`.
2. On failure, the error is logged and a new event is emitted to the **`user_created_dlq`** topic with this shape:

   ```json
   {
     "failedData": { "id": 1, "name": "Santosh KUmar Sah", "email": "Ssah5803@gmail.com" },
     "error": "Payment service failed",
     "failedAt": "2026-12-10T00:00:00.000Z"
   }
   ```

3. `handleDLQ` subscribes to `user_created_dlq` via `@EventPattern` and logs the received DLQ event, so failed messages are preserved for inspection or later replay instead of being lost.

> The current implementation throws `new Error('Payment service failed')` inside `handleUserCreated` on purpose, so every `user-created` event is routed to the DLQ to demonstrate the flow. Remove or guard that throw to process events normally.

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

The gateway publishes `user-created` to Kafka, and `notification-service` logs the event, the processing error, and the DLQ event:

```
Event Received { id: 1, name: 'Santosh KUmar Sah', email: 'Ssah5803@gmail.com' }
Payment service failed
DLQ EVENT RECEIVED
{ data: { failedData: {...}, error: 'Payment service failed', failedAt: ... } }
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

## Kafka topics

| Topic | Produced by | Consumed by |
| --- | --- | --- |
| `user-created` | `api-gateway` | `notification-service` |
| `user_created_dlq` | `notification-service` (on failure) | `notification-service` |

## Configuration

Service settings are currently hardcoded:

- **Kafka broker:** `localhost:9092` (see `api-gateway/src/app/app.module.ts`, `notification-service/src/main.ts`, and `notification-service/src/app/app.module.ts`)
- **DLQ topic:** `user_created_dlq` (see `notification-service/src/app/app.controller.ts`)
- **Gateway port:** `process.env.PORT` or `3000`
- **Global route prefix:** `api`

To point at a different broker (e.g. a remote cluster), update the `brokers` array in both services or wire them to environment variables.

## Stopping services

```sh
docker compose down
```
