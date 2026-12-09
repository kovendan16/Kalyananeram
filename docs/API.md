# API reference (Phase 1)

Base path `/api`. JSON in/out. Errors are always `{ "error": { "code", "message", "details?" } }`;
validation errors return `422` with `details.fields` mapping field → message.

Auth: `Authorization: Bearer <accessToken>`. The refresh token is the httpOnly cookie `kn_rt`.
`/auth/refresh` and `/auth/logout` also need the header `x-kn-client: web`.

## Auth

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/auth/register` | fullName, email, mobile, password, dob `YYYY-MM-DD`, gender, maritalStatus, religion?, community?, location{city,state?,country}, profileCreatedBy, acceptTerms `true` | 18+ enforced. Sends email + mobile OTP. `201 { next:'verify', identifier, verification }` |
| POST | `/auth/verify-otp` | identifier, channel `email\|mobile`, code | When both channels are verified: account active, returns `accessToken`, sets cookie |
| POST | `/auth/resend-otp` | identifier, channel | Always `200` (no account enumeration). 60 s cooldown |
| POST | `/auth/login` | identifier (email or mobile), password | `403 VERIFICATION_REQUIRED` if OTPs pending; `429 ACCOUNT_LOCKED` after 5 failures; reactivates deactivated accounts |
| POST | `/auth/refresh` | — | Rotates the refresh cookie, returns a new `accessToken` |
| POST | `/auth/logout` | — | Revokes the current refresh token |
| POST | `/auth/logout-all` | — | Auth required. Revokes all sessions |
| POST | `/auth/forgot-password` | identifier | Always `200` |
| POST | `/auth/reset-password` | identifier, code, newPassword | Revokes all sessions |
| GET | `/auth/me` | — | `{ user, profile: { profileCode, isPublished, completedSteps, completeness } }` |

## Account

| Method | Path | Body |
|---|---|---|
| POST | `/account/change-password` | currentPassword, newPassword |
| POST | `/account/deactivate` | password, reason? |
| POST | `/account/delete` | password, reason? |

## My profile

| Method | Path | Body |
|---|---|---|
| GET | `/profile/me` | Returns `{ profile, preferences, photos }` (owner view) |
| PUT | `/profile/me/personal` | displayName, heightCm, maritalStatus, motherTongue, religion, community?, subCommunity?, diet?, educationLevel, educationDetail?, occupationSector, occupation, annualIncome?, city, state?, country, about? |
| PUT | `/profile/me/family` | familyType, fatherOccupation?, motherOccupation?, brothers?, brothersMarried?, sisters?, sistersMarried?, familyStatus?, familyLocation?, aboutFamily? |
| PUT | `/profile/me/preferences` | ageMin, ageMax, heightMinCm?, heightMaxCm?, and arrays: maritalStatuses, religions, communities, motherTongues, educationLevels, occupationSectors, diets, countries, states, cities; otherPreferences? (empty array = no preference) |
| PATCH | `/profile/me/visibility` | hiddenFromDiscovery |

## Photos

| Method | Path | Body |
|---|---|---|
| GET | `/photos` | — |
| POST | `/photos` | multipart `photo` (JPEG/PNG/WebP ≤ 5 MB, ≥ 200 px), `visibility` `members\|connections` |
| PATCH | `/photos/:id` | visibility?, isPrimary `true`? |
| PUT | `/photos/:id/file` | multipart `photo` (replace) |
| POST | `/photos/reorder` | ids[] |
| DELETE | `/photos/:id` | — |
| GET | `/media/:id?exp&sig` | Signed URL returned by the API; no auth header needed |

All photo mutations filter by the caller's user ID; another user's photo returns `404`.

## Discovery (requires a published profile)

| Method | Path | Query |
|---|---|---|
| GET | `/discovery/search` | ageMin, ageMax, heightMin, heightMax, gender, religion, community, motherTongue, maritalStatus, education, occupation, diet, city, state, country (comma-separated lists), verifiedOnly, withPhoto, sort `match\|recent\|active`, page, limit ≤ 50 |
| GET | `/discovery/recommended` | limit ≤ 30 |
| GET | `/discovery/recently-joined` | — |
| GET | `/discovery/recently-active` | — |
| GET | `/profiles/:code` | Public profile (`KNxxxxxx`). Records a profile view. Hidden/inactive → `404` |

Cards and public profiles never include email, mobile, DOB, full legal name or internal IDs.

## Meta

`GET /meta/options`: option lists (religions, mother tongues, education levels…) shared by client and server.
`GET /health`

## Admin console (`/api/admin`)

Separate login, token type and refresh cookie (`kn_art`, 12 h) from members. Member tokens are rejected here and
admin tokens are rejected on member routes. Every route checks a **permission**, never a role name
(see `server/src/constants/permissions.js`).

| Method | Path | Permission | Notes |
|---|---|---|---|
| POST | `/admin/auth/login` | — | email, password. Locks after 5 failures |
| POST | `/admin/auth/refresh` · `/admin/auth/logout` | — | needs `x-kn-client` header |
| GET | `/admin/auth/me` | — | |
| POST | `/admin/auth/change-password` | — | currentPassword, newPassword (≥ 10 chars) |
| GET | `/admin/stats` | `dashboard:view` | Counts by status, new registrations, 14-day series. Modules not built yet return `null` |
| GET | `/admin/users?q&status&page&limit` | `users:view` | Search name/email/mobile/profile code. Contact masked without `users:contact:view` |
| GET | `/admin/users/:id` | `users:view` | Full record and moderation history. **The view itself is audited** (`user.view`) |
| POST | `/admin/users/:id/moderate` | `users:moderate` (+ `users:ban` for ban/unban) | action `warn\|restrict\|suspend\|ban\|restore`, reason (required), durationDays (suspend) |
| POST | `/admin/users/:id/delete` | `users:delete` | reason. Scrubs PII and keeps moderation history |
| GET/POST | `/admin/admins` | `admins:manage` | create: name, email, role, password |
| PATCH | `/admin/admins/:id` | `admins:manage` | role?, status?. You can't change yourself; the last active Super Admin is protected |
| GET | `/admin/audit-logs?action&targetId&actor&page` | `audit:view` | `action` is a prefix match, e.g. `user.` |

Effects of each status: **restricted** members can log in but are hidden from discovery. **suspended** (optionally
timed; lifts automatically at next login after expiry) and **banned** members are signed out everywhere and
can't log in.

## Reports

Member side (requires login):

| Method | Path | Notes |
|---|---|---|
| POST | `/reports` | multipart: `profileCode`, `category`, `context` (`profile\|photo`), `photoId?`, `description?`, up to 3 `evidence` images. Returns `reportId` (`RPT-XXXXXXX`). `409 REPORT_EXISTS` if the same member already has an open report for the same reason; max 10 per day |
| GET | `/reports/mine` | The reporter's reports with status and the public resolution text. Internal notes are never included |

Categories: fake_profile, impersonation, incorrect_identity, stolen_photos, inappropriate_photos, harassment,
fraud_scam, suspicious_behaviour, underage, spam, other. Statuses: submitted → under_review → action_taken /
rejected / closed.

Admin side (`reports:manage`): `GET /admin/reports?open|status|category`, `GET /admin/reports/:id` (evidence via signed
`/api/evidence/:id` URLs, audited as `report.view`), `POST /admin/reports/:id/status`, `POST /admin/reports/:id/notes`,
`POST /admin/photos/:id/visibility` (hide or restore one photo). Passing `reportId` to `/admin/users/:id/moderate` links the action
to the report and marks it *action taken*. Accounts with reports from ≥ 3 different members are **flagged for priority
review**. Nothing is ever actioned automatically.

## Changes in Dec 2026

- `annualIncome` → `monthlyIncome` (`below_25k … above_5l`). Existing data is converted automatically at startup (`scripts/migrate.js`).
- Profile: `smoking`, `drinking` (`no | occasionally | yes`), `showInPublicShowcase` (opt-in, default off).
- Preferences: `smoking[]`, `drinking[]`, `minMonthlyIncome` (null = any), `mandatory[]` (must-have criteria, applied as hard filters
  in recommendations and search; search accepts `mustHaves=false` to switch them off), and search filters `smoking`, `drinking`, `minIncome`.
- Photos: maximum 5 per member.
- `GET /public/showcase`: anonymous, opted-in members only. Returns first name + initial, age, city, occupation and a photo that is visible to all members. No profile codes.
