import { z } from 'zod';
export const findingSchema = z.object({ code: z.string().min(1), severity: z.enum(['LOW','MEDIUM','HIGH']), description: z.string().min(1), confidence: z.number().min(0).max(1) });
export const resultSchema = z.object({ complete: z.boolean(), findings: z.array(findingSchema), confidence: z.number().min(0).max(1), explanation: z.string().min(1) });
export type Finding = z.infer<typeof findingSchema>;
export type Result = z.infer<typeof resultSchema>;
export interface Agent<I, O extends Result> { readonly name: string; readonly input: z.ZodType<I>; readonly output: z.ZodType<O>; run(input: I): Promise<O> }
export const documentSchema = z.object({ kind: z.string().min(1), expiresAt: z.string().date().nullable() });
export const caseSchema = z.object({
  id: z.string(), applicant: z.string(), product: z.string(), country: z.string(),
  reviewData: z.object({
    documents: z.array(documentSchema),
    identity: z.object({ legalName: z.string(), dateOfBirth: z.string().date().nullable(), documentName: z.string(), documentDateOfBirth: z.string().date().nullable() }),
    screening: z.object({ pep: z.boolean(), sanctions: z.boolean(), jurisdictionRisk: z.enum(['LOW','MEDIUM','HIGH']), flags: z.array(z.string()) })
  })
});
export type ReviewCase = z.infer<typeof caseSchema>;
export const evidenceSchema = z.object({ documents: resultSchema, identity: resultSchema, risk: resultSchema, failedAgents: z.array(z.string()) });
export const recommendationSchema = resultSchema.extend({ recommendation: z.enum(['Approve','Reject','Refer_For_Manual_Review']) });
export type Recommendation = z.infer<typeof recommendationSchema>;
