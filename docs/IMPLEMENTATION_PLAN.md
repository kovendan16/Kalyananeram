# Implementation plan

## Starting point

The repository was empty apart from the brand assets, so there was no existing code to preserve.
The plan below is a fresh build, organised so each phase plugs into seams prepared by Phase 1.

## Architecture

```
client (React, Vite, Tailwind)  ──/api──▶  server (Express 5)
                                             ├─ middleware: helmet, CORS, rate limits, zod validation, auth
                                             ├─ controllers → services → models (Mongoose)
                                             ├─ services/notifications   provider adapters (console/SMTP/MSG91…)
                                             ├─ services/storage         photo storage (local dev / Cloudinary)
                                             ├─ services/relationship    single source of truth for viewer↔owner access
                                             ├─ services/matching        preference scoring
                                             └─ (Phase 2+) verification, moderation, payments, jobs
```

Key decisions:

- **Access token in memory, refresh token in an httpOnly cookie** scoped to `/api/auth`, rotated
  on every use and stored hashed. Replaying a rotated token (outside a 10 s multi-tab grace window)
  revokes the whole session family. Cookie-authenticated endpoints also need an `x-kn-client`
  header, which cross-site forms cannot send (CSRF defence).
- **All profile output goes through `profile.service` serializers** (`toCard`, `toPublicProfile`).
  Nothing else returns profile data, so contact details, DOB and internal IDs cannot leak by accident.
- **Photos are never stored in MongoDB.** Uploads are file-type checked by their magic bytes,
  re-encoded to WebP and stripped of all metadata, including GPS. Photo URLs are signed and short-lived,
  and are only created for viewers allowed to see that photo.
- **Badges are set only by the module that performed the check.** `badges.email` and
  `badges.mobile` are set by OTP verification. `badges.identity` and `badges.selfie` are reserved
  for Phase 2 provider callbacks. A mock provider result can never set them.
- **Discovery uses denormalised flags** on the profile (`accountActive`, `isPublished`,
  `hiddenFromDiscovery`), kept in sync by `syncAccountState()` whenever an account's status changes.

## Phase 1: Authentication, profiles, discovery (done)

| Area | Delivered |
|---|---|
| Registration | All required fields, backend 18+ check, mobile normalised to E.164, duplicate email/mobile prevention (abandoned unverified sign-ups don't lock an address), explicit consent |
| Verification | Email + mobile OTP (HMAC-hashed, 10 min expiry, 5 attempts, resend cooldown); account activates and signs in once both are verified |
| Login | Email **or** mobile, generic errors, constant-time handling of unknown users, lockout after 5 failures |
| Sessions | 15 min JWT access, 30 day rotating refresh, logout, logout-all, password change/reset revoke all sessions |
| Account | Deactivate (reversible by logging in), delete (removes profile/photos/prefs, scrubs PII, frees email/mobile) |
| Profile wizard | About you → Family → Partner preferences → Photos; completeness score; publishes when the first three are done; DOB/gender locked |
| Photos | Up to 8, primary, replace, delete, reorder, per-photo visibility (members / connections) |
| Discovery | Filters (age, height, religion, community, mother tongue, marital status, education, profession, diet, city/state/country, ID-verified, with photo), sort by match/recent/active, pagination, recommendations, recently joined/active, profile view tracking |
| Matching | Weighted score over 10 criteria; mutual = 60% your preferences + 40% theirs |
| UI | Landing, register, verify, login, forgot password, wizard, dashboard, discover, profile detail, preferences, settings, with loading, error, empty and success states throughout |
| Tests | 37 API tests including cross-user photo isolation, PII-leak checks, query-injection, token reuse |

## Phase 2: Identity verification

- Models: `IdentityVerification` (user, method `aadhaar_kyc|digilocker|selfie_liveness`, provider,
  providerRef, status `not_started|pending|under_review|verified|failed|rejected`, timestamps,
  masked reference only), `VerificationConsent` (purpose, text version, IP, timestamp).
  Stored in a separate collection, never joined into profile responses.
- `services/verification/` adapter interface: `startSession()`, `verifyCallback(signature, body)`,
  `fetchResult(ref)`. Real adapters for the chosen KYC and liveness providers, plus a `mock` adapter
  that is refused when `NODE_ENV=production`. Mock results are tagged `isMock` and **never** set
  public badges.
- Flow: consent → redirect to the provider-hosted flow (no Aadhaar number or OTP ever touches our
  servers) → signed webhook → validate signature and transaction reference → update status → set
  `badges.identity` / `badges.selfie`.
- UI: Verification centre page; status badges on cards and profiles (already rendered by `<VerificationBadges>`).

## Phase 3: Interests, shortlists, messaging, notifications

- Models: `Interest` (from, to, status, unique pair), `Shortlist`, `UserBlock`, `Conversation`,
  `Message`, `Notification`.
- `relationship.service` gains `isConnected` (accepted interest) and `isBlocked`, which
  automatically unlocks connections-only photos and hides blocked users from discovery.
- Socket.IO with JWT handshake. Users join rooms for their own conversations only. Read receipts. Rate limits.
- Notification service: in-app + email for interest received/accepted and new messages, with jobs
  run through BullMQ when `REDIS_URL` is set and in-process otherwise.

## Phase 4: Reports, moderation, admin

- Models: `UserReport` (reportId, category, status, dedupe key), `ReportEvidence` (screenshots in
  private storage), `ModerationAction`, `Admin` (separate collection, roles: super_admin,
  verification_manager, moderator, support_agent), `AuditLog` (immutable, append-only).
- Permission matrix middleware `requirePermission('reports:act')`.
- Admin app routes: dashboard stats, users, verification queue, reports, audit logs.
- Safety: repeated-report detection, duplicate photo hash flags, ban-evasion check against hashed
  identifiers of banned accounts. Everything goes to **human review**. Reports never ban anyone automatically.

## Phase 5: Subscriptions and analytics

- Models: `Plan`, `Subscription`, `Payment`, `Invoice`.
- Razorpay Orders + Checkout, server-side signature verification, webhook handling (idempotent),
  activation/expiry jobs, failed-payment handling, recurring payments only via Razorpay
  Subscriptions/e-mandate with explicit consent. Payment code lives in its own module, separate
  from verification.
- Entitlements (`canUseAdvancedFilters`, `interestQuota`, `seeProfileViewers`) checked on the server.
