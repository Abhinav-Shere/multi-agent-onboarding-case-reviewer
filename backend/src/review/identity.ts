import { z } from 'zod';
import { Agent, caseSchema, resultSchema, type Result } from './contracts.js';
const input = caseSchema.pick({ applicant: true, reviewData: true });
type Input = z.infer<typeof input>;
export const identityAgent: Agent<Input, Result> = {
  name: 'Identity Consistency', input, output: resultSchema,
  async run(value) {
    const identity = value.reviewData.identity;
    const findings: Result['findings'] = [];
    const normalize = (s: string) => s.trim().replace(/\s+/g,' ').toLocaleLowerCase();
    if (normalize(value.applicant) !== normalize(identity.legalName) || normalize(identity.legalName) !== normalize(identity.documentName)) findings.push({ code: 'NAME_MISMATCH', severity: 'HIGH', description: 'Applicant, legal, and document names do not match.', confidence: 1 });
    if (identity.dateOfBirth && identity.documentDateOfBirth && identity.dateOfBirth !== identity.documentDateOfBirth) findings.push({ code: 'DOB_MISMATCH', severity: 'HIGH', description: 'Dates of birth do not match.', confidence: 1 });
    if (!identity.legalName || !identity.documentName) findings.push({ code: 'IDENTITY_INCOMPLETE', severity: 'MEDIUM', description: 'Identity name evidence is incomplete.', confidence: 1 });
    return { complete: true, findings, confidence: 1, explanation: findings.length ? 'Identity inconsistencies found.' : 'Supplied identity fields are consistent.' };
  }
};
