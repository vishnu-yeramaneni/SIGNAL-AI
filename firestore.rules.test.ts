// Security Rules Verification Specification for SIGNALX (Dirty Dozen Adversarial Suite)
// Intended for @firebase/rules-unit-testing when running against local Firestore emulator.

export interface AdversarialCase {
  id: string;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 'DD-01',
    name: 'Unauthenticated Write',
    collection: 'research_reports',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Anonymous/null auth creating a research report must fail.',
  },
  {
    id: 'DD-02',
    name: 'Unverified Email Write',
    collection: 'portfolio_holdings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Authenticated user with email_verified=false must be denied.',
  },
  {
    id: 'DD-03',
    name: 'Identity Spoofing on Create',
    collection: 'research_reports',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'User A setting ownerId to User B must fail validation.',
  },
  {
    id: 'DD-04',
    name: 'Shadow Field Injection',
    collection: 'portfolio_holdings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Injecting undeclared fields such as isAdmin=true must fail hasOnly.',
  },
  {
    id: 'DD-05',
    name: 'Owner Mutation on Update',
    collection: 'portfolio_holdings',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Attempting to change ownerId or createdAt on update must fail.',
  },
  {
    id: 'DD-06',
    name: 'Timestamp Forgery',
    collection: 'research_reports',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Providing a client timestamp that does not equal request.time must fail.',
  },
  {
    id: 'DD-07',
    name: 'ID Poisoning',
    collection: 'research_reports',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Document IDs failing ^[a-zA-Z0-9_\\-]+$ or exceeding 128 chars must fail.',
  },
  {
    id: 'DD-08',
    name: 'Type Poisoning',
    collection: 'portfolio_holdings',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Updating numeric shares to a string or negative value must fail.',
  },
  {
    id: 'DD-09',
    name: 'Resource Exhaustion',
    collection: 'assistant_queries',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Exceeding string size caps (e.g. >3000 chars) must fail.',
  },
  {
    id: 'DD-10',
    name: 'Array Overflow',
    collection: 'research_reports',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Providing more than 10 entries in bullPoints or bearPoints must fail.',
  },
  {
    id: 'DD-11',
    name: 'Cross-User Read',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'User A reading User B profile or report must fail.',
  },
  {
    id: 'DD-12',
    name: 'Blanket List Query',
    collection: 'research_reports',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Listing research_reports without scoping to ownerId == request.auth.uid must fail.',
  },
];
