import { z } from 'zod';
import { Agent, evidenceSchema, recommendationSchema, type Recommendation } from './contracts.js';
type Input = z.infer<typeof evidenceSchema>;
export const recommendationAgent: Agent<Input, Recommendation> = {
  name: 'Recommendation', input: evidenceSchema, output: recommendationSchema,
  async run(value) {
    const results = [value.documents, value.identity, value.risk];
    const findings = results.flatMap(r => r.findings);
    const unsafe = value.failedAgents.length > 0 || results.some(r => !r.complete || !r.explanation || r.confidence < 0.8);
    const recommendation = unsafe ? 'Refer_For_Manual_Review' : findings.some(f => f.code === 'SANCTIONS_MATCH') ? 'Reject' : findings.length ? 'Refer_For_Manual_Review' : 'Approve';
    return { recommendation, complete: !unsafe, findings: [], confidence: unsafe ? 0 : Math.min(...results.map(r => r.confidence)), explanation: unsafe ? 'Review is incomplete or an agent failed. Manual review required.' : recommendation === 'Approve' ? 'All checks completed with no findings.' : recommendation === 'Reject' ? 'Synthetic sanctions flag requires rejection review.' : 'Findings require a human reviewer.' };
  }
};
