import { z } from 'zod';
import { Agent, caseSchema, resultSchema, type Result } from './contracts.js';
const input = caseSchema.pick({ product: true, reviewData: true });
type Input = z.infer<typeof input>;
export const documentAgent: Agent<Input, Result> = {
  name: 'Document Completeness', input, output: resultSchema,
  async run(value) {
    const required = value.product.toLowerCase().includes('corporate') || value.product.toLowerCase().includes('business') ? ['identity','address','registration'] : ['identity','address'];
    const findings: Result['findings'] = [];
    for (const kind of required) if (!value.reviewData.documents.some(d => d.kind === kind)) findings.push({ code: 'MISSING_DOCUMENT', severity: 'MEDIUM', description: `Missing required ${kind} document`, confidence: 1 });
    const today = new Date().toISOString().slice(0,10);
    for (const doc of value.reviewData.documents) if (doc.expiresAt && doc.expiresAt < today) findings.push({ code: 'EXPIRED_DOCUMENT', severity: 'HIGH', description: `Expired ${doc.kind} document`, confidence: 1 });
    return { complete: true, findings, confidence: 1, explanation: findings.length ? 'Required document issues found.' : 'Required documents are present and current.' };
  }
};
