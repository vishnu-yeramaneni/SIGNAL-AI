# SIGNALX Security Specification (Payload-First TDD)

## 1. Data Invariants
1. Every document in `users`, `research_reports`, `portfolio_holdings`, and `assistant_queries` is strictly owned by a single verified Firebase Auth user (`ownerId == request.auth.uid`, or `uid == userId == request.auth.uid` for `/users/{userId}`).
2. All document IDs (`userId`, `reportId`, `holdingId`, `queryId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
3. No unverified email accounts may write to Firestore (`request.auth.token.email_verified == true`).
4. All `createdAt` and `updatedAt` fields must equal `request.time` on creation, and `createdAt` and `ownerId` are immutable on update.
5. Unbounded arrays are prohibited; `bullPoints`, `bearPoints`, `factChecks`, and `sourceRefs` are capped at `<= 10` elements with string type and size checks.
6. Every `allow list` rule evaluates `resource.data.ownerId == request.auth.uid` directly in the rule so cross-tenant queries are always rejected.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create `/research_reports/rep1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create `/portfolio_holdings/h1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User A creates `/research_reports/rep2` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create `/portfolio_holdings/h2` including undeclared `"isAdmin": true` -> `PERMISSION_DENIED`.
5. **Owner Mutation on Update**: User A updates `/portfolio_holdings/h1` changing `ownerId` to `"userB"` -> `PERMISSION_DENIED`.
6. **Timestamp Forgery**: Create `/research_reports/rep3` with client-supplied past `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/research_reports/bad$id/../../../etc` or >128 char document ID -> `PERMISSION_DENIED`.
8. **Type Poisoning**: Update `shares` on `/portfolio_holdings/h1` to a string `"1000"` or negative `-5` -> `PERMISSION_DENIED`.
9. **Resource Exhaustion (1MB String)**: Create `/assistant_queries/q1` with `explanation` > 3000 chars -> `PERMISSION_DENIED`.
10. **Array Overflow**: Create `/research_reports/rep4` with 25 items in `bullPoints` -> `PERMISSION_DENIED`.
11. **Cross-User Read (PII / Private Data)**: User A calls `get` on `/users/userB` or `/research_reports/userB_rep` -> `PERMISSION_DENIED`.
12. **Blanket List Query**: User A queries `collection('research_reports')` without `where('ownerId', '==', userA)` -> `PERMISSION_DENIED`.
