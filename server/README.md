# Backend

## Email verification

Customer registration creates an email verification token that expires after 24 hours. MongoDB stores only its SHA-256 hash. Verification is completed by sending the token in the JSON body to `POST /api/auth/verify-email`; the request also uses the existing CSRF cookie/token flow.

The email link targets `${CLIENT_ORIGIN}/verify-email?token=<token>`. The frontend verification page reads the token and submits it through the existing CSRF-protected endpoint. Customer registration is available at `/signup`; it never accepts a public role selection.

`POST /api/auth/resend-verification` requires an authenticated session and CSRF token. Configure all existing SMTP variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`) to deliver verification emails. Registration reports `verificationEmailSent: false` if SMTP is unavailable; resend returns an explicit service-unavailable response instead of claiming delivery.

## Customer account API

## Google sign-in

Google sign-in uses Google Identity Services in the browser to obtain an ID token. The browser sends that credential to `POST /api/auth/google` using the same CSRF token and session cookie as other authentication requests. The server uses Google's Node authentication library to verify the token signature and configured audience, then checks the issuer, expiry, verified email, and subject before creating or signing in a customer. The Google ID token is never used as the application session.

To configure Google sign-in:

1. In Google Cloud Console, create or select a project and configure the OAuth consent screen with the app name, support email, and authorized audience.
2. Create an OAuth client ID with application type **Web application**.
3. Add the exact site origin (for local development, `http://localhost:5173`) under **Authorized JavaScript origins**. This flow uses a popup and does not need an authorized redirect URI.
4. Set that client ID as `VITE_GOOGLE_CLIENT_ID` in the frontend build environment and as `GOOGLE_CLIENT_ID` in the backend environment. They must match. The frontend value is public; never put a client secret in the frontend.
5. Restart/rebuild both services. If the credential does not match the configured audience or Google does not return a verified email, sign-in is rejected.

Google sign-in creates customer accounts only. Existing accounts are found by their verified email, and suspended or disabled accounts remain blocked. Existing 2FA is still required after Google identity verification. Email/password signup and its verification email flow remain available.

The authenticated account APIs use the current session only: `GET/PATCH /api/auth/me`, `POST /api/auth/change-password`, and `GET/PATCH /api/auth/theme`. All state-changing requests require the existing CSRF token. The frontend proxies `/api/auth` to `http://localhost:4000` during Vite development. For a separately hosted frontend and backend, set the public build-time variable `VITE_API_BASE_URL` to the backend origin and configure the backend's existing `CLIENT_ORIGIN` and secure cross-site session-cookie settings. `VITE_API_BASE_URL` is an API origin, not a credential; never put secrets in `VITE_` variables.

The account settings page at `/account` groups profile, security, notifications, and appearance. Theme preference is stored locally for immediate loading and synchronized to the authenticated user through the existing theme API. `/forgot-password` and `/reset-password?token=...` use the existing one-time, expiring password reset endpoints. Notification settings currently explain essential account emails; no customer notification-preference API is configured.

## Two-factor authentication

Two-factor authentication uses TOTP compatible with Google Authenticator and Microsoft Authenticator. Generate a server-only 32-byte encryption key and set `TOTP_ENCRYPTION_KEY` to its 64-character hexadecimal representation:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Set this value in the backend environment, never in frontend variables or source control. Production startup requires it; without it, two-factor endpoints return `503` in development/test. Keep a secure backup: existing encrypted TOTP secrets cannot be decrypted if the key is lost or rotated without migrating those records.

Authenticated endpoints:

- `GET /api/auth/2fa/status` — return whether 2FA is enabled.
- `POST /api/auth/2fa/setup` — create a 10-minute setup, returning a QR image and manual key only during setup.
- `POST /api/auth/2fa/enable` — verify a six-digit code and enable 2FA; recovery codes are returned once.
- `POST /api/auth/2fa/disable` — disable after current-password and authenticator-code verification.
- `POST /api/auth/2fa/recovery-codes` — replace recovery codes after current-password and authenticator-code verification; new codes are returned once.

After password verification at login, accounts with 2FA receive only a short-lived pending session; it does not authenticate access to account APIs. `POST /api/auth/2fa/verify-login` completes sign-in with a TOTP or one-time recovery code. All state-changing calls use the existing CSRF protection and dedicated rate limits. TOTP secrets are AES-256-GCM encrypted at rest; recovery codes are stored only as SHA-256 hashes. The account page includes the setup/security UI, and `/verify-2fa` is the frontend login verification URL.

## Customer, admin, owner, and enquiry models

Customer, Admin, and Owner accounts use the existing `User` model, `users` collection, and `role` field. This keeps authentication, sessions, and current `User` references on the same IDs without creating parallel identity collections. A partial unique index on the owner role ensures there can be only one owner. Public signup always creates a customer; admin and owner roles can only be granted by controlled backend operations. Admin endpoints accept admin and owner roles, while owner-only operations should use the `requireOwner` authorization middleware.

### Initial Owner account and recovery

From the backend folder, run:

```sh
npm run owner:bootstrap
```

The command prompts for the owner email and name, then requests the password without echoing it to the terminal. It creates a new Owner account or promotes an active customer/admin account with that email, replacing its password and revoking existing sessions. The command creates no public registration endpoint. Log in at `/account` using the entered email and password; complete 2FA if it was already enabled on the promoted account.

The command is one-time: it will refuse to create or promote another account after an Owner exists. For account recovery or to change the Owner email, run:

```sh
npm run owner:bootstrap -- --recover
```

Recovery requires the current Owner email, optionally accepts a replacement email, securely prompts for a new password, and revokes existing sessions. It only updates the existing Owner record and cannot promote another account. Keep database access restricted to trusted operators and take the normal database backup before account recovery. The existing email/password reset flow remains available when the Owner can receive account email.

Enquiries are stored in the `enquiries` collection in the database selected by `MONGODB_URI`. Replace any database-name placeholder in the URI with the intended Atlas database name; the application does not choose a separate database. A pending enquiry remains in that collection after verification, with `emailVerified: true` and `status: new`.

### Public enquiry email verification and notification

The Contact form submits an unauthenticated JSON request to `POST /api/enquiries`. MongoDB and the configured SMTP service must be available. Required fields:

```json
{
  "fullName": "Taylor Customer",
  "email": "taylor@example.com",
  "phone": "9876543210",
  "businessName": "Taylor Studio",
  "websiteType": "Business Website Development",
  "budget": "I would like to discuss this",
  "projectDetails": "I need a new website for my growing business."
}
```

Inputs are normalized and strictly validated; unexpected fields (including `role` and `customer`) are rejected. Phone numbers are normalized by removing spaces and hyphens, then must be exactly 10 digits, start with 6–9, and not consist of a repeated digit. The optional `website` field is a honeypot: a non-empty value is acknowledged but not stored. Submission is limited to five requests per IP per 15 minutes. Identical enquiries with the same normalized email and phone are deduplicated for a rolling five-minute window using the existing server-keyed HMAC and unique sparse index; the fingerprint stores no raw enquiry content, and the same enquiry can be submitted again after the window. A duplicate receives a `409` response with: “Your enquiry has already been received. Our team will contact you soon.”

New enquiries start with `status: pending_verification` and `emailVerified: false`. A six-digit OTP is sent to the submitted email address, expires after five minutes, and is stored only as an HMAC hash keyed with the server session secret. Customers have five verification attempts, a 60-second resend cooldown, and at most three resends per enquiry. Verification and resend requests also have per-IP rate limits.

- `POST /api/enquiries` — validate and save a pending enquiry, then send the OTP. A successful response includes the opaque `enquiryId` and resend cooldown.
- `POST /api/enquiries/verify-email` — JSON body: `{ "enquiryId": "<id>", "otp": "123456" }`. A valid code marks the enquiry verified, clears the OTP fields, changes its status to `new`, and triggers the admin notification.
- `POST /api/enquiries/resend-otp` — JSON body: `{ "enquiryId": "<id>" }`. Sends a replacement code when the enquiry is eligible and past its cooldown.

The admin email is sent only after successful OTP verification and includes the customer's name, email, phone, requested service, and message. A successful email verification response reports `notificationSent`; if delivery fails, the email remains verified but the API and Contact form explicitly report that the studio could not be notified. SMTP credentials and OTP values are never returned by the API or logged.

### Admin enquiry management

Administrators can use `/admin/enquiries` after signing in through `/account` with an admin account. The dashboard reads from the existing `Enquiry` model and requires the authenticated session plus the admin role for every `/api/admin/enquiries` endpoint. Status changes also require the existing CSRF token. The list supports name/email/phone search, status filters, and page-based pagination; detail responses omit OTP and deduplication fields. Unverified enquiries are visible but their status cannot be changed until email verification completes.

Supported admin statuses are `new`, `contacted`, `in_progress`, `completed`, and `rejected`. Existing `pending_verification` and legacy `cancelled` records remain visible and filterable. No additional collections or indexes are required.

Configure these server environment variables for OTP delivery and admin notifications:

```env
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=
ADMIN_NOTIFICATION_EMAIL=
```

`SMTP_SECURE` is optional and defaults to `true` for port 465 and `false` otherwise. `ADMIN_NOTIFICATION_EMAIL` is the recipient for verified enquiry notifications. If SMTP or the admin recipient is not configured, enquiry submission returns `503` and does not claim that a code was sent. The Contact form includes OTP entry, a resend countdown, and verification feedback.
