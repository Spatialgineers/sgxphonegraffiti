# SGX-Rffiti Firestore Security Specification

## Scope
This ruleset protects the SGX-Rffiti applet database (`ai-studio-sgxphonegraffiti-9ccde15e-a421-4297-bb36-c5714f6cfd50`).
SGX Pass XP/profile data lives separately in the Summit database (`ai-studio-sgxliveengine-630b78e7-0845-4046-9176-53bab53744ac`), whose rules are maintained in `summitxr`.

No PII (email, phone, address) is stored in this database.

## Data Invariants
1. **Default Deny**: Every unmatched path is denied (`allow read, write: if false`).
2. **Verified Owner Only**: Both `/users/{userId}/prefs/current` and `/users/{userId}/presets/{presetId}` require `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`.
3. **Identity Integrity**: `ownerId` must equal `request.auth.uid` and `userId` on create and remain immutable on update.
4. **No Shadow Fields**: `create` enforces exact required/allowed keys via `hasAll` + `hasOnly`; `update` enforces `affectedKeys().hasOnly(...)` per action branch and re-validates via `isValidStudioPrefs` / `isValidSprayPreset`.
5. **Bounded Types & Enums**: Every string has `.size()` bounds and regex/enum guards matching `firebase-blueprint.json`. Every number (`size`, `pressure`, `scatter`, `dripIntensity`) is bounded to the engine's exact safe range.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `createdAt` is immutable on update.
7. **ID Poisoning Guard**: `userId` and `presetId` must match `^[a-zA-Z0-9_-]+$` and be `<= 128` chars on single-document operations (`get`, `create`, `update`, `delete`).
8. **Secure List Queries**: `allow list` on `/users/{userId}/presets` evaluates both `isVerifiedOwner(userId)` and `resource.data.ownerId == request.auth.uid`. No `list` permission exists on `/users` or `/users/{userId}/prefs`.

## Dirty Dozen Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated read/write** to `/users/alice/prefs/current`.
2. **Unverified email write** (`email_verified: false`) to `/users/alice/prefs/current`.
3. **Cross-user read** by `bob` on `/users/alice/presets/p1`.
4. **Owner ID spoofing**: `alice` creates `/users/alice/presets/p1` with `ownerId: "bob"`.
5. **Shadow field injection**: `alice` creates `/users/alice/prefs/current` with extra field `isAdmin: true`.
6. **Shadow update injection**: `alice` updates `/users/alice/presets/p1` with extra field `role: "owner"`.
7. **Client-forged timestamp**: `alice` creates preset with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
8. **Immutable field tampering**: `alice` updates preset changing `createdAt` or `ownerId`.
9. **ID poisoning**: `alice` creates `/users/alice/presets/<200-char junk or slashes>`.
10. **Value poisoning (hex)**: `alice` sets `color: "javascript:alert(1)"`.
11. **Value poisoning (out-of-range numeric)**: `alice` sets `pressure: 9999` or `size: -5`.
12. **Unscoped list attempt**: `bob` lists `/users/alice/presets` or queries `/users`.
