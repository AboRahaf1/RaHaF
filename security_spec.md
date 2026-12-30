# Security Specification & Payload-First TDD — مخزني برو

## 1. Data Invariants
1. **Default-Deny & Email Verification**: All Firestore access is denied by default. Every read and write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **No Self-Assigned Privileges**: A newly registered user may only create `/users/{uid}` with `role == 'viewer'` and `active == false`, except the bootstrapped verified administrator (`waledahmed5544@gmail.com`).
3. **PII Isolation**: User email addresses are stored exclusively in `/users/{uid}/private/info`, readable only by the owner or verified admin. Customer phone/email/address inside invoices are encrypted client-side with AES-GCM-256 before writing to `encryptedContact`.
4. **Immutable Audit Trail**: Stock `movements` are append-only by authorized staff (`admin`, `manager`, `cashier`) and can never be modified or deleted by non-admins.
5. **Strict RBAC**:
   - `admin`: full access including role management, deleting products, resolving support tickets, managing backups and settings.
   - `manager`: manage products, invoices, movements, broadcasts, backups, settings.
   - `cashier`: create sales invoices, record movements, adjust stock quantities via sales, read products/notifications, create support tickets.
   - `viewer` (active): read-only access to dashboard/products/invoices/reports and create own support tickets.
   - Pending users (`active == false`): blocked from reading or writing all business collections.
6. **Temporal & Structural Integrity**: All `createdAt` / `updatedAt` timestamps must match `request.time`. All strings, numbers, lists, and document IDs are strictly bounded.

## 2. The Dirty Dozen Adversarial Payloads
1. **Privilege Escalation on Create**: `{ uid: "eve", displayName: "Eve", role: "admin", active: true }` -> `PERMISSION_DENIED`
2. **Shadow Field Injection on Product**: `{ ...validProduct, isVerified: true }` -> `PERMISSION_DENIED`
3. **ID Poisoning**: Document path `/products/` with 200-char random ID -> `PERMISSION_DENIED`
4. **Unverified Admin Email Spoof**: Token `{ email: "waledahmed5544@gmail.com", email_verified: false }` -> `PERMISSION_DENIED`
5. **PII Cross-User Read**: Non-admin user reading `/users/otherUid/private/info` -> `PERMISSION_DENIED`
6. **Negative Product Quantity**: `{ ...validProduct, quantity: -10 }` -> `PERMISSION_DENIED`
7. **Owner ID Spoofing on Invoice**: `{ ...validInvoice, ownerId: "victimUid" }` -> `PERMISSION_DENIED`
8. **Fake Client Timestamp**: `{ ...validProduct, createdAt: Timestamp("2020-01-01") }` -> `PERMISSION_DENIED`
9. **Terminal State Override on Cancelled Invoice**: Updating an invoice with `status == 'cancelled'` as cashier/manager -> `PERMISSION_DENIED`
10. **Support Ticket Reply Injection by Non-Admin**: Updating `reply` or `status` as ticket owner -> `PERMISSION_DENIED`
11. **Oversized Invoice Items Array**: `{ ...validInvoice, items: new Array(60).fill(...) }` -> `PERMISSION_DENIED`
12. **Blanket Inactive User List Query**: Listing `/products` while `active == false` -> `PERMISSION_DENIED`
