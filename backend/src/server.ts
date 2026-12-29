import 'dotenv/config';
import express from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { ReviewOrchestrator } from './review/orchestrator.js';

const db = new PrismaClient();
const app = express();
app.use(express.json());
const idSchema = z.string().min(1);
const startSchema = z.object({ mode: z.enum(['HUMAN_APPROVAL_REQUIRED', 'EXCEPTION_ONLY']).default('HUMAN_APPROVAL_REQUIRED') });
const decisionSchema = z.object({ decision: z.enum(['APPROVE', 'REJECT']), reason: z.string().trim().min(5).max(2000), reviewer: z.string().trim().min(2).default('synthetic-reviewer-001') });
const createSchema = z.object({
  applicant: z.string().trim().min(2).max(120), product: z.string().trim().min(2).max(120), country: z.string().trim().length(2),
  identity: z.object({ legalName: z.string().trim().min(2), dateOfBirth: z.string().date().nullable(), documentName: z.string().trim().min(2), documentDateOfBirth: z.string().date().nullable() }),
  address: z.object({ line1: z.string().trim().min(2), city: z.string().trim().min(2), region: z.string().trim().min(2), postalCode: z.string().trim().min(2) }),
  employment: z.object({ status: z.string().trim().min(2), employer: z.string().trim().max(120) }),
  documents: z.array(z.object({ kind: z.enum(['identity','address','registration']), expiresAt: z.string().date().nullable() })),
  screening: z.object({ pep: z.boolean(), sanctions: z.boolean(), jurisdictionRisk: z.enum(['LOW','MEDIUM','HIGH']), flags: z.array(z.string().trim().min(1)) })
});
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/api/cases', async (_req, res, next) => {
  try { res.json(await db.onboardingCase.findMany({ include: { workflow: true, findings: true }, orderBy: { createdAt: 'desc' } })); }
  catch (error) { next(error); }
});
app.post('/api/cases', async (req, res, next) => {
  try {
    const input = createSchema.parse(req.body);
    const id = `CASE-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const item = await db.onboardingCase.create({ data: {
      id, applicant: input.applicant, product: input.product, country: input.country.toUpperCase(),
      reviewData: { identity: input.identity, address: input.address, employment: input.employment, documents: input.documents, screening: input.screening },
      workflow: { create: { stage: 'RECEIVED' } }, logs: { create: { actor: 'synthetic-reviewer-001', action: 'Synthetic case created' } }
    }, include: { workflow: true, findings: true } });
    res.status(201).json(item);
  } catch (error) { next(error); }
});
app.get('/api/cases/:id', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const item = await db.onboardingCase.findUnique({ where: { id }, include: { workflow: true, executions: true, findings: true, decisions: true, logs: true } });
    if (!item) { res.status(404).json({ error: 'Case not found' }); return; }
    res.json(item);
  } catch (error) { next(error); }
});
app.post('/api/cases/:id/review', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const { mode } = startSchema.parse(req.body ?? {});
    const item = await db.onboardingCase.findUnique({ where: { id } });
    if (!item) { res.status(404).json({ error: 'Case not found' }); return; }
    res.json(await new ReviewOrchestrator(db).review(item, mode));
  } catch (error) { next(error); }
});
app.get('/api/cases/:id/executions', async (req, res, next) => {
  try {
    const caseId = idSchema.parse(req.params.id);
    if (!await db.onboardingCase.findUnique({ where: { id: caseId } })) { res.status(404).json({ error: 'Case not found' }); return; }
    res.json(await db.agentExecution.findMany({ where: { caseId }, include: { findings: true }, orderBy: { startedAt: 'asc' } }));
  } catch (error) { next(error); }
});
app.get('/api/cases/:id/trace', async (req, res, next) => {
  try {
    const caseId = idSchema.parse(req.params.id);
    const item = await db.onboardingCase.findUnique({ where: { id: caseId }, include: { workflow: true, executions: { include: { findings: true }, orderBy: { startedAt: 'asc' } }, decisions: true, logs: { orderBy: { createdAt: 'asc' } } } });
    if (!item) { res.status(404).json({ error: 'Case not found' }); return; }
    res.json({ workflow: item.workflow, executions: item.executions, decisions: item.decisions, audit: item.logs });
  } catch (error) { next(error); }
});
app.get('/api/cases/:id/audit', async (req, res, next) => {
  try {
    const caseId = idSchema.parse(req.params.id);
    if (!await db.onboardingCase.findUnique({ where: { id: caseId } })) { res.status(404).json({ error: 'Case not found' }); return; }
    res.json(await db.auditLog.findMany({ where: { caseId }, orderBy: { createdAt: 'asc' } }));
  } catch (error) { next(error); }
});
app.post('/api/cases/:id/decision', async (req, res, next) => {
  try {
    const caseId = idSchema.parse(req.params.id);
    const { decision, reason, reviewer } = decisionSchema.parse(req.body);
    const stage = decision === 'APPROVE' ? 'APPROVED' : 'DECLINED';
    const result = await db.$transaction(async tx => {
      const claimed = await tx.workflowStatus.updateMany({ where: { caseId, stage: 'AWAITING_HUMAN' }, data: { stage, finalizedBy: reviewer, finalizedAt: new Date() } });
      if (!claimed.count) throw new Error('DECISION_NOT_ALLOWED');
      const record = await tx.humanDecision.create({ data: { caseId, reviewer, outcome: decision === 'APPROVE' ? 'APPROVE' : 'DECLINE', rationale: reason } });
      await tx.auditLog.create({ data: { caseId, actor: reviewer, action: `Human ${decision}: ${reason}` } });
      return record;
    });
    res.json({ decision: result, workflowState: stage });
  } catch (error) { next(error); }
});
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const code = error instanceof Error ? error.message : '';
  const status = error instanceof z.ZodError ? 400 : ['REVIEW_ALREADY_STARTED', 'DECISION_NOT_ALLOWED'].includes(code) ? 409 : 500;
  if (status === 500) console.error(error);
  res.status(status).json({ error: status === 400 ? 'Invalid request' : status === 409 ? code : 'Internal server error' });
});
const port = z.coerce.number().int().positive().parse(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
