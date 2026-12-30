/**
 * Security TDD Specification Runner for Makhzani Pro Firestore Rules
 * Documents expected PERMISSION_DENIED outcomes for the Dirty Dozen payloads.
 * Run with @firebase/rules-unit-testing against the Firestore emulator.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Privilege Escalation on Create', expected: 'PERMISSION_DENIED', target: 'users/eve', note: 'role=admin, active=true denied for non-bootstrap user' },
  { id: 2, name: 'Shadow Field Injection on Product', expected: 'PERMISSION_DENIED', target: 'products/p1', note: 'isVerified shadow field blocked by hasOnly()' },
  { id: 3, name: 'ID Poisoning', expected: 'PERMISSION_DENIED', target: 'products/' + 'a'.repeat(200), note: 'isValidId() rejects IDs > 128 chars' },
  { id: 4, name: 'Unverified Admin Email Spoof', expected: 'PERMISSION_DENIED', target: 'products/p1', note: 'isSignedIn() requires email_verified == true' },
  { id: 5, name: 'PII Cross-User Read', expected: 'PERMISSION_DENIED', target: 'users/other/private/info', note: 'restricted to isOwner || isAdmin' },
  { id: 6, name: 'Negative Product Quantity', expected: 'PERMISSION_DENIED', target: 'products/p1', note: 'quantity >= 0 enforced' },
  { id: 7, name: 'Owner ID Spoofing on Invoice', expected: 'PERMISSION_DENIED', target: 'invoices/inv1', note: 'ownerId == request.auth.uid enforced' },
  { id: 8, name: 'Fake Client Timestamp', expected: 'PERMISSION_DENIED', target: 'products/p1', note: 'createdAt == request.time enforced' },
  { id: 9, name: 'Terminal State Override on Cancelled Invoice', expected: 'PERMISSION_DENIED', target: 'invoices/inv1', note: 'existing().status != cancelled required for non-admin' },
  { id: 10, name: 'Support Ticket Reply Injection', expected: 'PERMISSION_DENIED', target: 'supportTickets/t1', note: 'only isAdmin() may update reply/status' },
  { id: 11, name: 'Oversized Invoice Items Array', expected: 'PERMISSION_DENIED', target: 'invoices/inv1', note: 'items.size() <= 50 enforced' },
  { id: 12, name: 'Inactive User Blanket List Query', expected: 'PERMISSION_DENIED', target: 'products', note: 'isActiveMember() rejects active=false users' },
] as const;
