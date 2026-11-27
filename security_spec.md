# Hearthvale Firestore Security Specification

## Collections & Access Matrix

| Collection | Read | Create | Update | Delete |
| --- | --- | --- | --- | --- |
| `/playerProfiles/{uid}` | Authenticated (`isAuthenticated()`) | Owner (`isOwner(uid)`) with strict schema & `uid == auth.uid` | Owner (`isOwner(uid)`) preserving immutable `uid` & `createdAt` | Owner (`isOwner(uid)`) or Admin (`isAdmin()`) |
| `/playerPrivate/{uid}` | Owner (`isOwner(uid)`) or Admin (`isAdmin()`) ONLY | Owner (`isOwner(uid)`) with verified email matching `request.auth.token.email` | Owner (`isOwner(uid)`) preserving immutable `uid` | Owner (`isOwner(uid)`) |
| `/worldZones/{zoneId}` | Authenticated (`isAuthenticated()`) | Owner where `zoneId == request.auth.uid` and `ownerUid == request.auth.uid` | Owner where `resource.data.ownerUid == request.auth.uid` and immutable `id`, `ownerUid`, `createdAt` | Owner or Admin (`isAdmin()`) |
| `/{document=**}` | DENIED | DENIED | DENIED | DENIED |

## Security Invariants
1. **Default Deny**: All unspecified collections/subcollections are explicitly denied.
2. **PII Isolation**: Emails live exclusively inside `/playerPrivate/{uid}`, never inside `/playerProfiles/{uid}` or `/worldZones/{zoneId}`.
3. **Strict Ownership & Anti-Spoofing**: `uid` / `ownerUid` must equal `request.auth.uid`, and `zoneId` must equal `request.auth.uid` (guaranteeing at most 1 Home Zone per player).
4. **Input Validation & Bounds**: All strings have strict length caps (`1..64`), hex colors match `^#[0-9a-fA-F]{6}$`, coordinates are bounded to playable valley bounds (`-32..32`), and `radius` is bounded to `6..15`.
5. **Verified Admin**: Only `Earthcoder@gmail.com` with `email_verified == true` holds admin override privileges.
