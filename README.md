# Banking onboarding case reviewer

Synthetic banking operations demo built with React, TypeScript, Vite, Tailwind CSS, Lucide React, Express, Zod, Prisma, and SQLite. It records review evidence and workflow decisions. It does not open accounts or perform banking transactions. No real customer data should be entered.

## Architecture

The `frontend/` workspace is a responsive operations dashboard. It calls the Express API through Vite's development proxy. The `backend/src/server.ts` module validates requests and exposes case and workflow routes. `backend/src/review/` contains four independent agents with Zod input/output contracts and the supervisor. Prisma persists cases, workflow status, executions, findings, human decisions, and audit events in SQLite. Migrations live in `backend/prisma/migrations/`.

The Document Completeness agent checks required document kinds and expiry. Business and corporate products require registration evidence. The Identity Consistency agent checks applicant, legal, and document names plus supplied birth dates. The Risk Indicator agent evaluates supplied synthetic PEP, sanctions, jurisdiction, and other flags. The Recommendation agent consumes the first three typed results and returns `Approve`, `Reject`, or `Refer_For_Manual_Review` with an explanation. These agents use deterministic rules and supplied data. They do not call an external screening service or model.

The supervisor starts a case with an atomic `RECEIVED` to `IN_REVIEW` transition, runs the three evidence agents, and passes their results to the recommendation agent. Each agent has one retry after a failed or incomplete result. Attempts, errors, timestamps, confidence, findings, and audit events are persisted. A failed check forces a manual referral. Duplicate review starts return HTTP 409. An unexpected orchestration error routes the case to `AWAITING_HUMAN`.

## Decisions and autonomy

A recommendation is advisory. The workflow records the actual final state separately. In `HUMAN_APPROVAL_REQUIRED` mode, every recommendation waits at `AWAITING_HUMAN`. In `EXCEPTION_ONLY` mode, only a complete `Approve` result with all checks successful, no findings, and confidence at least 0.8 is automatically finalized. Reject, Refer, failed, and incomplete results wait for a human. A human decision requires a reason of at least five characters and a reviewer identity. The demo defaults to `synthetic-reviewer-001`. Final states are `APPROVED` and `DECLINED`.

For a safe autonomy progression, begin with human approval for every case. Compare recommendations with human outcomes, inspect false positives and false negatives, and monitor failures before enabling exception-only handling in a controlled test environment. Production use needs independently validated eligibility rules and operating controls.

## Requirements and setup

Use Node.js 22 or newer and npm 10 or newer. On a fresh checkout, run these commands from the repository root:

```powershell
npm install
Copy-Item backend/.env.example backend/.env
npm run setup
npm test
npm run build
npm run dev
```

Open `http://localhost:5173`. The backend listens on `http://localhost:4000`. To run the steps individually:

```powershell
npm exec --workspace backend -- prisma migrate deploy
npm run seed
npm test
npm run build
npm run dev
```

`npm run setup` generates the Prisma client, deploys migrations, and seeds the database. The default `DATABASE_URL=file:./dev.db` resolves relative to `backend/prisma/schema.prisma`, so SQLite is stored at `backend/prisma/dev.db`. Set `PORT` in `backend/.env` if needed. If the backend port changes, update the Vite proxy in `frontend/vite.config.ts` too.

## Synthetic cases

The seed is idempotent and preserves existing review results. The four assessment examples are `SYN-LOW-RISK`, `SYN-MISSING-DOC`, `SYN-IDENTITY-MISMATCH`, and `SYN-SANCTIONS`. Additional `CASE-1001` through `CASE-1005` development records are included. Some legacy development records already have non-received states and cannot be reviewed again. Create a new synthetic case in the UI for a fresh workflow.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Health response |
| GET | `/api/cases` | List cases and workflow summaries |
| POST | `/api/cases` | Create a validated synthetic case |
| GET | `/api/cases/:id` | Case details |
| POST | `/api/cases/:id/review` | Start review with `mode` |
| GET | `/api/cases/:id/executions` | Agent executions and findings |
| GET | `/api/cases/:id/trace` | Workflow, executions, decisions, audit |
| GET | `/api/cases/:id/audit` | Audit history |
| POST | `/api/cases/:id/decision` | Human `APPROVE` or `REJECT` with reason |

Example review body:

```json
{"mode":"HUMAN_APPROVAL_REQUIRED"}
```

Example decision body:

```json
{"decision":"APPROVE","reason":"Synthetic evidence reviewed","reviewer":"synthetic-reviewer-001"}
```

The frontend uses these APIs for case creation, review, execution monitoring, recommendation evidence, human decisions, and audit history. The Vitest suite covers each agent, recommendation logic, both modes, retries, incomplete results, SQLite persistence, and a UI interaction with mocked API responses.

## Assumptions and limitations

All evidence is user supplied and synthetic. Name matching is normalized for whitespace and case only. Document rules are simplified by product label. Jurisdiction risk is a supplied flag, not a live country assessment. Confidence values represent deterministic rule completion and are not calibrated probabilities. The API has no authentication or authorization, and the reviewer identity is supplied by the client. This is appropriate only for local demonstration. The SQLite integration tests create isolated case IDs in the configured development database and delete their records afterward.

## Security and productionization

Before real use, add authenticated reviewer identities and role based authorization, immutable audit storage, encrypted data handling, retention rules, rate limits, request logging with sensitive data redaction, concurrency controls across workers, transactional job processing, and validated external document and screening providers. Conduct legal and compliance review of decision policies. Keep automatic decisions disabled until eligibility rules and failure behavior are independently tested. Do not treat a synthetic sanctions flag or this demo's recommendation as a real screening result.

## AI tool disclosure

Codex assisted with the project architecture, implementation, documentation, and tests. The architecture keeps each agent's contract and responsibility separate, centralizes workflow transitions in the supervisor, and separates recommendations from final decisions so failure and uncertainty cannot silently become an automatic approval.

