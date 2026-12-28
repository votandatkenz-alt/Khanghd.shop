# Security Specification - Nông Trại Mây

## 1. Data Invariants
1. Public catalog collections (`/accounts/{accountId}` and `/servicePackages/{packageId}`) contain zero PII and may be read by any visitor, while writes (`create`, `update`, `delete`) are restricted strictly to verified administrators.
2. Customer orders (`/orders/{orderId}`) contain PII (`customerEmail`, `customerName`, `contactPhone`, `farmTag`) and MUST be readable (`get` and `list`) only by the owning user (`resource.data.userId == request.auth.uid`) or a verified administrator.
3. On order creation, `userId` must match `request.auth.uid`, `email_verified` must be `true`, `status` must be `'pending'`, `adminNote` must be `''`, and timestamps (`createdAt`, `updatedAt`) must equal `request.time`.
4. Non-admin order updates are restricted strictly to cancelling one's own `pending` order (`status: 'cancelled'`, `updatedAt: request.time`). Orders in terminal states (`completed`, `cancelled`) cannot be modified by non-admins.
5. Admin privileges require either `request.auth.token.email_verified == true && request.auth.token.email == 'votandatkenz@gmail.com'` OR existence of `/admins/{request.auth.uid}`.

## 2. The "Dirty Dozen" Rejected Payloads
1. **Identity Spoofing on Order Create**: `{"userId": "other_uid", ...}` -> `PERMISSION_DENIED`
2. **Unverified Admin Email Spoofing**: `auth: { email: "votandatkenz@gmail.com", email_verified: false }` creating `/accounts/a1` -> `PERMISSION_DENIED`
3. **Shadow Field Injection on Account Create**: `{"code": "HD-1", ..., "isFeaturedGhost": true}` -> `PERMISSION_DENIED`
4. **Shadow Field Injection on Order Create**: `{"orderCode": "NTM-1", ..., "discountOverride": 999999}` -> `PERMISSION_DENIED`
5. **Status Shortcutting on Order Create**: `{"status": "completed", ...}` -> `PERMISSION_DENIED`
6. **Non-Admin AdminNote Tampering**: User updating `adminNote` on `/orders/o1` -> `PERMISSION_DENIED`
7. **Post-Terminal State Mutation**: Non-admin updating `/orders/o1` when `existing.status == 'completed'` -> `PERMISSION_DENIED`
8. **Cross-User Order Read (PII Leak)**: User B calling `get('/orders/userA_order')` -> `PERMISSION_DENIED`
9. **Blanket Order List Scraping**: User B calling unfiltered `list('/orders')` -> `PERMISSION_DENIED`
10. **Client-Spoofed Timestamp**: Creating order with `createdAt: Timestamp(2020, 1, 1)` instead of `serverTimestamp()` -> `PERMISSION_DENIED`
11. **Value Poisoning on Account Price**: Updating `price: -50000` or `price: "free"` -> `PERMISSION_DENIED`
12. **Path ID Poisoning**: Creating `/orders/invalid$id$with$1500chars` -> `PERMISSION_DENIED`
