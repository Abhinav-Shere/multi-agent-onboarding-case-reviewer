import 'dotenv/config';
import { PrismaClient, Stage, Severity } from '@prisma/client';
const db = new PrismaClient();
const cases = [
  { id: 'CASE-1001', applicant: 'Avery Morgan', product: 'Business checking', country: 'US', stage: Stage.RECEIVED, findings: [], documents: ['identity','address','registration'], pep: false, sanctions: false },
  { id: 'CASE-1002', applicant: 'Northstar Trading LLC', product: 'Corporate account', country: 'US', stage: Stage.IN_REVIEW, findings: [{ severity: Severity.MEDIUM, description: 'Ownership document requires review' }], documents: ['identity','registration'], pep: false, sanctions: false },
  { id: 'CASE-1003', applicant: 'Samira Patel', product: 'Personal checking', country: 'GB', stage: Stage.NEEDS_INFO, findings: [{ severity: Severity.LOW, description: 'Proof of address pending' }], documents: ['identity'], pep: true, sanctions: false },
  { id: 'CASE-1004', applicant: 'Jordan Lee', product: 'Personal checking', country: 'US', stage: Stage.RECEIVED, findings: [], documents: ['identity','address'], pep: false, sanctions: false },
  { id: 'CASE-1005', applicant: 'Taylor Reed', product: 'Personal checking', country: 'US', stage: Stage.RECEIVED, findings: [], documents: ['identity'], pep: false, sanctions: false },
  { id: 'SYN-LOW-RISK', applicant: 'Morgan Vale', product: 'Personal checking', country: 'US', stage: Stage.RECEIVED, findings: [], documents: ['identity','address'], pep: false, sanctions: false },
  { id: 'SYN-MISSING-DOC', applicant: 'Riley Stone', product: 'Personal checking', country: 'US', stage: Stage.RECEIVED, findings: [], documents: ['identity'], pep: false, sanctions: false },
  { id: 'SYN-IDENTITY-MISMATCH', applicant: 'Casey Brooks', product: 'Personal checking', country: 'US', stage: Stage.RECEIVED, findings: [], documents: ['identity','address'], pep: false, sanctions: false },
  { id: 'SYN-SANCTIONS', applicant: 'Jamie Cross', product: 'Personal checking', country: 'US', stage: Stage.RECEIVED, findings: [], documents: ['identity','address'], pep: false, sanctions: true }
];
async function main() {
  for (const item of cases) {
    await db.onboardingCase.upsert({
      where: { id: item.id },
      update: {},
      create: {
        id: item.id, applicant: item.applicant, product: item.product, country: item.country,
        reviewData: { documents: item.documents.map(kind => ({ kind, expiresAt: null })), identity: { legalName: item.applicant, documentName: item.id === 'SYN-IDENTITY-MISMATCH' ? 'Different Name' : item.applicant, dateOfBirth: null, documentDateOfBirth: null }, screening: { pep: item.pep, sanctions: item.sanctions, jurisdictionRisk: 'LOW', flags: [] } },
        workflow: { create: { stage: item.stage } },
        findings: { create: item.findings },
        logs: { create: { actor: 'seed', action: 'Synthetic case created' } }
      }
    });
  }
}
main().finally(() => db.$disconnect());
