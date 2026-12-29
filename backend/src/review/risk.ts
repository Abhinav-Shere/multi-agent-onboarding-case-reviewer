import { z } from 'zod';
import { Agent, caseSchema, resultSchema, type Result } from './contracts.js';
const input = caseSchema.pick({ country: true, reviewData: true });
type Input = z.infer<typeof input>;
export const riskAgent: Agent<Input, Result> = {
  name: 'Risk Indicator', input, output: resultSchema,
  async run(value) {
    const s = value.reviewData.screening;
    const findings: Result['findings'] = [];
    if (s.sanctions) findings.push({ code: 'SANCTIONS_MATCH', severity: 'HIGH', description: 'Synthetic sanctions screening flag.', confidence: 1 });
    if (s.pep) findings.push({ code: 'PEP_MATCH', severity: 'HIGH', description: 'Synthetic politically exposed person flag.', confidence: 1 });
    if (s.jurisdictionRisk !== 'LOW') findings.push({ code: 'JURISDICTION_RISK', severity: s.jurisdictionRisk, description: `${value.country} jurisdiction risk marked ${s.jurisdictionRisk} in supplied synthetic data.`, confidence: 1 });
    for (const flag of s.flags) findings.push({ code: 'OTHER_RISK', severity: 'MEDIUM', description: flag, confidence: 1 });
    return { complete: true, findings, confidence: 1, explanation: findings.length ? 'Synthetic risk indicators found.' : 'No supplied risk indicators found.' };
  }
};
