import { PrismaClient, type OnboardingCase, type ReviewMode } from '@prisma/client';
import { Agent, type Result } from './contracts.js';
import { documentAgent } from './documents.js';
import { identityAgent } from './identity.js';
import { riskAgent } from './risk.js';
import { recommendationAgent } from './recommendation.js';
const fallback: Result = { complete: false, findings: [], confidence: 0, explanation: 'Agent execution failed.' };
export class ReviewOrchestrator {
  constructor(private readonly db: PrismaClient, private readonly retries = 1) {}
  private async execute<I, O extends Result>(caseId: string, agent: Agent<I,O>, raw: unknown): Promise<O | null> {
    const execution = await this.db.agentExecution.create({ data: { caseId, agent: agent.name, state: 'PENDING' } });
    for (let attempt = 1; attempt <= this.retries + 1; attempt++) {
      await this.db.agentExecution.update({ where: { id: execution.id }, data: { state: 'RUNNING', attempt, startedAt: new Date() } });
      await this.db.auditLog.create({ data: { caseId, actor: agent.name, action: `Attempt ${attempt} started` } });
      try {
        const input = agent.input.parse(raw);
        const result = agent.output.parse(await agent.run(input));
        if (!result.complete) throw new Error('Incomplete agent result');
        await this.db.$transaction([
          this.db.agentExecution.update({ where: { id: execution.id }, data: { state: 'COMPLETED', endedAt: new Date(), confidence: result.confidence, result: JSON.parse(JSON.stringify(result)), error: null } }),
          this.db.finding.createMany({ data: result.findings.map(f => ({ caseId, executionId: execution.id, ...f })) }),
          this.db.auditLog.create({ data: { caseId, actor: agent.name, action: `Completed attempt ${attempt}` } })
        ]);
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await this.db.agentExecution.update({ where: { id: execution.id }, data: { state: 'FAILED', endedAt: new Date(), error: message } });
        await this.db.auditLog.create({ data: { caseId, actor: agent.name, action: `Attempt ${attempt} failed: ${message}` } });
      }
    }
    return null;
  }
  async review(item: OnboardingCase, mode: ReviewMode) {
    const caseId = item.id;
    const claimed = await this.db.workflowStatus.updateMany({ where: { caseId, stage: 'RECEIVED' }, data: { stage: 'IN_REVIEW', mode } });
    if (claimed.count !== 1) throw new Error('REVIEW_ALREADY_STARTED');
    await this.db.auditLog.create({ data: { caseId, actor: 'Supervisor', action: `Review started in ${mode} mode` } });
    try {
    const raw = { ...item, reviewData: item.reviewData };
    const [documents, identity, risk] = await Promise.all([
      this.execute(caseId, documentAgent, raw), this.execute(caseId, identityAgent, raw), this.execute(caseId, riskAgent, raw)
    ]);
    const failedAgents = [!documents && documentAgent.name, !identity && identityAgent.name, !risk && riskAgent.name].filter((x): x is string => typeof x === 'string');
    const evidence = { documents: documents ?? fallback, identity: identity ?? fallback, risk: risk ?? fallback, failedAgents };
    const recommendation = await this.execute(caseId, recommendationAgent, evidence);
    const safe = !failedAgents.length && !!recommendation?.complete;
    const finalRecommendation = safe ? recommendation!.recommendation : 'Refer_For_Manual_Review';
    const results = [documents, identity, risk];
    const eligible = mode === 'EXCEPTION_ONLY' && safe && finalRecommendation === 'Approve' && results.every(r => r && r.confidence >= 0.8 && r.findings.length === 0) && recommendation!.confidence >= 0.8;
    const explanation = safe ? recommendation!.explanation : 'An agent failed or returned incomplete results. Manual review required.';
    await this.db.$transaction([
      this.db.workflowStatus.update({ where: { caseId }, data: { stage: eligible ? 'APPROVED' : 'AWAITING_HUMAN', recommendation: finalRecommendation, explanation, finalizedBy: eligible ? 'AUTOMATIC_CONTROL' : null, finalizedAt: eligible ? new Date() : null } }),
      this.db.auditLog.create({ data: { caseId, actor: 'Supervisor', action: `Recommendation: ${finalRecommendation}. ${eligible ? 'Automatically finalized under Exception Only.' : 'Awaiting human decision.'}` } })
    ]);
    return { recommendation: finalRecommendation, explanation, workflowState: eligible ? 'APPROVED' : 'AWAITING_HUMAN', failedAgents, executions: await this.db.agentExecution.findMany({ where: { caseId }, orderBy: { startedAt: 'desc' } }) };
    } catch (error) {
      await this.db.workflowStatus.update({ where: { caseId }, data: { stage: 'AWAITING_HUMAN', recommendation: 'Refer_For_Manual_Review', explanation: 'Review interrupted. Manual review required.' } });
      await this.db.auditLog.create({ data: { caseId, actor: 'Supervisor', action: 'Review interrupted. Routed to human review.' } });
      throw error;
    }
  }
}
