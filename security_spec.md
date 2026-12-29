# Security Specification — PENUGASAN APIP SUMEDANG (Firestore Sync)

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`sections`, `opdChunks`) belongs exclusively to the verified Firebase user whose `uid == userId` and `email_verified == true`.
2. Unauthenticated or unverified users cannot read, list, create, update, or delete any document.
3. No document ID may exceed 128 characters or contain characters outside `^[a-zA-Z0-9_\-]+$`.
4. `sectionId` must strictly match the allowlist of 13 application state slices.
5. `chunkId` must strictly match `^chunk_[0-9]+$`.
6. `ownerId`, `uid`, `section`, `chunkIndex`, and `createdAt` are immutable after document creation.
7. `createdAt` (on create) and `updatedAt` (on create & update) must strictly equal `request.time`.
8. Shadow fields outside the explicit `hasOnly` allowlist are rejected on both create and update.
9. `items` arrays are strictly bounded (`<= 5000` for sections, `<= 300` for opdChunks) and non-empty arrays must have a `map` at index 0.
10. All `allow list` rules explicitly enforce `resource.data.ownerId == request.auth.uid`.
11. All collections not explicitly matched are denied by the default-deny catch-all rule.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-user read**: Authenticated User B attempts `get /users/USER_A/sections/assignments` -> `PERMISSION_DENIED`.
2. **Cross-user list**: Authenticated User B attempts `list /users/USER_A/sections` -> `PERMISSION_DENIED`.
3. **Unverified email spoof**: User with `email_verified: false` writes `/users/USER_A` -> `PERMISSION_DENIED`.
4. **Owner spoofing on create**: User A creates `/users/USER_A/sections/assignments` with `ownerId: "USER_B"` -> `PERMISSION_DENIED`.
5. **Owner mutation on update**: User A updates `/users/USER_A/sections/assignments` changing `ownerId` -> `PERMISSION_DENIED`.
6. **Shadow field injection**: User A adds `isAdmin: true` to `/users/USER_A` -> `PERMISSION_DENIED`.
7. **Section ID poisoning**: User A creates `/users/USER_A/sections/../../hack` or `arbitrary_section` -> `PERMISSION_DENIED`.
8. **Chunk ID poisoning**: User A creates `/users/USER_A/opdChunks/not_a_chunk` -> `PERMISSION_DENIED`.
9. **Client timestamp forgery**: User A creates section with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Immutable createdAt overwrite**: User A updates section altering `createdAt` -> `PERMISSION_DENIED`.
11. **Value poisoning / oversized array**: User A writes `items` with non-map element `[123]` or `opdChunks.items.size() > 300` -> `PERMISSION_DENIED`.
12. **Blanket/unmatched collection access**: User A reads/writes `/admin/config` or `/test/connection` -> `PERMISSION_DENIED`.
