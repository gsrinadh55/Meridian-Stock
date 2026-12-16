# Meridian Stock Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document in `suppliers`, `products`, `purchases`, `sales`, `inventoryMovements`, and `forecastSnapshots` MUST carry an `ownerId` matching `request.auth.uid`, immutable after creation.
2. **PII Isolation**: User profiles in `/users/{userId}` contain `email` and business settings and are readable/writable ONLY by `userId == request.auth.uid` or a verified bootstrap admin.
3. **Referential Integrity**: A `PurchaseOrder` cannot be created without an existing `Product` and `Supplier` owned by the caller. A `SaleRecord`, `InventoryMovement`, or `ForecastSnapshot` cannot be created without an existing `Product` owned by the caller.
4. **Immutable Audit Ledger**: `inventoryMovements` are create-only audit entries; updates are permanently forbidden.
5. **Terminal State Locking**: Once a `PurchaseOrder` reaches `'received'` or `'cancelled'`, its fields cannot be mutated by non-admin callers.
6. **Temporal Integrity**: `createdAt` and `updatedAt` MUST equal `request.time`; `createdAt` is immutable on update.
7. **Verified Identity**: All write operations require `request.auth.token.email_verified == true`.
8. **Role Escalation Prevention**: Users creating `/users/{userId}` may only set `role: 'owner'` and cannot alter `role` or `uid` on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (Product Create)**: Creating `/products/p1` with `ownerId: "victim_uid"` while authenticated as `"attacker_uid"`. -> Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection (Product Create)**: Creating `/products/p2` with an undeclared ghost field `isVerified: true`. -> Expected: `PERMISSION_DENIED`.
3. **Privilege Escalation (User Profile Update)**: Updating `/users/attacker_uid` to change `role` from `"owner"` to `"admin"`. -> Expected: `PERMISSION_DENIED`.
4. **PII Blanket Read**: Reading `/users/victim_uid` while signed in as `"attacker_uid"`. -> Expected: `PERMISSION_DENIED`.
5. **Unscoped List Query**: Listing `/products` without `where('ownerId', '==', auth.uid)`. -> Expected: `PERMISSION_DENIED`.
6. **Orphaned Sale Write**: Creating `/sales/s1` referencing a nonexistent or foreign `productId`. -> Expected: `PERMISSION_DENIED`.
7. **Terminal State Bypass (Purchase Order)**: Updating `/purchases/po1` when existing `status == "received"` back to `"pending"`. -> Expected: `PERMISSION_DENIED`.
8. **Audit Log Tampering**: Updating `/inventoryMovements/m1` to alter `quantityChange` from `-5` to `0`. -> Expected: `PERMISSION_DENIED`.
9. **Resource Exhaustion / ID Poisoning**: Creating `/suppliers/<150-char-invalid-id$!>` or injecting a 2,000-character string into `name`. -> Expected: `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Creating `/products/p3` with backdated `createdAt` instead of `serverTimestamp()` (`request.time`). -> Expected: `PERMISSION_DENIED`.
11. **Value Poisoning on Allowed Update Key**: Updating `/products/p1` `currentStock` to a negative value (`-50`) or string (`"100"`). -> Expected: `PERMISSION_DENIED`.
12. **Unverified Email Write**: Creating `/suppliers/sup1` with `request.auth.token.email_verified == false`. -> Expected: `PERMISSION_DENIED`.
