# Kalyana Neram · கல்யாண நேரம்

A privacy-first matrimonial platform (MERN): verified profiles, preference-based matchmaking, and
human-moderated safety.

| Folder | What |
|---|---|
| `server/` | Express 5 + Mongoose API (`src/`), Jest tests (`tests/`), demo seed (`scripts/`) |
| `client/` | React 19 + Vite + Tailwind v4 web app |
| `brand/` | Logo source files (SVG) and preview |
| `docs/` | [Implementation plan](docs/IMPLEMENTATION_PLAN.md) · [API reference](docs/API.md) |

## Quick start (development)

Requires Node 20+. Nothing else: when `MONGO_URI` is empty, the server starts a local MongoDB
automatically (data in `server/.data/`) and fills it with 40 demo members.

```bash
npm run install:all
npm run dev            # API on :5000, web app on http://localhost:5173
```

Demo logins: `groom@demo.kn` / `bride@demo.kn`, password `Demo@1234`.

**Admin console:** http://localhost:5173/admin. In dev a Super Admin is created automatically:
`superadmin@kalyananeram.local` / `Admin@123456`. In production, create the first one with
`ADMIN_NAME=… ADMIN_EMAIL=… ADMIN_PASSWORD=… npm --prefix server run create-admin`, then add the
rest of the team from the console.

In development, OTP codes are printed in the API console **and** shown on the verify screen
(`DEV_EXPOSE_OTP`). This is hard-disabled when `NODE_ENV=production`.

## Tests

```bash
npm test               # 51 API tests: auth, OTP, sessions, profile, photos, discovery, isolation, admin RBAC
```

## Production configuration

Copy `server/.env.example` to `server/.env`. In production the server refuses to start without
`JWT_ACCESS_SECRET`, `OTP_PEPPER`, `MEDIA_SIGNING_SECRET` and `MONGO_URI`. Set
`STORAGE_DRIVER=cloudinary` (+ credentials, `npm i cloudinary`), `EMAIL_PROVIDER=smtp`
(`npm i nodemailer`) and `SMS_PROVIDER=msg91` (DLT-registered template). Serve the client build
(`npm run build` → `client/dist`) behind the same origin as `/api`, over HTTPS.

## Status

- **Phase 1 — done:** registration with email + mobile OTP, login by email or mobile, JWT access +
  rotating refresh tokens, forgot password, deactivate/delete, 4-step profile wizard, photo upload
  with metadata stripping and per-photo visibility, discovery with filters, recommendations, profile
  view tracking.
- **Admin console — done (core):** role-based access (Super Admin, Verification Manager, Moderator,
  Support Agent), dashboard, member search and detail, warn/restrict/suspend/ban/restore/delete with
  required reasons, admin team management, append-only audit log. Verification and report queues
  plug in with Phases 2 and 4.
- Phases 2–5: see the [implementation plan](docs/IMPLEMENTATION_PLAN.md).
