# SocialX Security Specification (Phase 0 TDD)

## Data Invariants
1. Private PII (`email`) lives solely in `/users/{userId}` and is readable/writable only by `userId`.
2. Public profiles in `/publicUsers/{userId}` contain zero PII and validate strict types, lengths, and `username` regex `^[a-z0-9_.]+$`.
3. Every Reel (`/reels/{reelId}`) and Post (`/posts/{postId}`) requires `visibility == 'public'`, an owning `authorId == request.auth.uid`, and server timestamps (`request.time`).
4. Likes on Reels/Posts use deterministic doc ID `{userId}` matching `request.auth.uid`, paired atomically (`existsAfter`) with `likesCount` `+/- 1` updates.
5. Comments require parent document existence and strictly match `targetId` to the parent wildcard.
6. Follows use deterministic doc ID `{followerId}_{followingId}`, forbid self-follows, and require `followerId == request.auth.uid`.
7. Notifications are strictly readable/deletable/updatable (only `read` field) by `recipientId`; creation requires `actorId == request.auth.uid` and `recipientId != request.auth.uid`.
8. Conversations contain exactly 2 participants (`participantIds.size() == 2`), and messages enforce the Master Gate against parent `participantIds`.

## Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Shadow field `isAdmin: true` injected on `/publicUsers/{uid}` create.
2. Cross-user PII read `GET /users/{otherUid}` by a signed-in user.
3. Unverified email user writing a Reel (`email_verified: false`).
4. Spoofed `authorId: otherUid` on `/reels/{reelId}` create.
5. Oversized `reelId` (200 chars) or invalid characters (`../hack`) on create.
6. Client-forged `createdAt` timestamp (not equal to `request.time`) on `/posts/{postId}`.
7. Direct like-count inflation (`likesCount: 9999`) without a matching atomic like document.
8. Non-string or >500 char comment text injected into `/reels/{reelId}/comments/{id}`.
9. Self-follow edge `{ followerId: uid, followingId: uid }` on `/follows/{id}`.
10. Reading another user's notifications (`WHERE recipientId == otherUid`).
11. Sending a chat message into a conversation where caller is NOT in `participantIds`.
12. Modifying immutable `authorId` or `createdAt` during a Reel update.
