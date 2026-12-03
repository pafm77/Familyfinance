# Security Specification — LarSeguro Family Vault

## 1. Data Invariants
1. **Strict Multi-Tenant Isolation**: Every financial ledger item, recurring rule, shopping item, calendar event, and notification belongs to a single `familyId` and can only be read or mutated by verified members of `/families/{familyId}/members/{uid}` (or the `ownerUid`).
2. **End-to-End Encryption Boundary**: Sensitive titles, amounts, category names, notes, and event details are encrypted client-side with AES-256-GCM before crossing into Firestore (`encryptedPayload` + `iv`).
3. **Immutable Ownership & Temporal Integrity**: `createdBy`, `familyId`, and `createdAt` are immutable after creation and validated against `request.auth.uid` and `request.time`.
4. **Role Escalation Prevention**: A joining partner cannot assign themselves `role: 'admin'`; joining requires a valid, unused `/invites/{inviteCode}` document matching the target `familyId`.
5. **Path & Payload Bounds**: Every path ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every string has explicit `.size()` bounds, and every array (`memberUids`, `authorizedUids`, `readByUids`) is bounded to `<= 5`.
6. **Zero Blanket Reads / Secure List Queries**: No `allow read: if isSignedIn()`. Every `allow list` checks `request.auth.uid in resource.data.authorizedUids` without expensive `get()`/`exists()` fan-out.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Email Spoof**: Signed-in token with `email_verified: false` attempting to create `/families/fam_1`.
2. **Ghost Field Shadow Injection**: Creating `/users/{uid}` with an extra undocumented field `{ isAdmin: true }`.
3. **ID Poisoning**: Creating `/families/../../../etc/passwd` or a 1,500-character document ID.
4. **Self-Assigned Admin Role**: Partner creating `/families/{familyId}/members/{partnerUid}` with `role: 'admin'`.
5. **Orphaned Subcollection Write**: Creating `/families/nonexistent_fam/ledger/item_1` without a parent vault.
6. **Forged Author Identity**: Creating a ledger entry with `createdBy: "victim_uid"`.
7. **Forged Timestamp Backdating**: Creating a ledger entry with client-supplied `createdAt` not equal to `request.time`.
8. **Cross-Family List Scraping**: User B querying `collectionGroup` or `families/fam_A/ledger` without their UID in `authorizedUids`.
9. **Immutable Owner Tampering**: Updating `families/{familyId}` to change `ownerUid` or `e2eeSalt`.
10. **Oversized Payload / Denial of Wallet**: Sending a 100KB `encryptedPayload` string to `/families/{familyId}/shopping/{itemId}`.
11. **Unbounded Array Injection**: Sending `authorizedUids` with 100 fake UIDs.
12. **PII Cross-Read**: User B calling `get(/users/userA)` to read User A's active vault pointer.
