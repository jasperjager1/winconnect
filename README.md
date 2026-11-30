# WinConnect

Local connections. Limitless opportunities.

WinConnect is a private, invitation-only Winchester internship pilot with public source code. The React client calls Vercel Functions. Supabase Auth manages passwords and one-time codes. Supabase PostgreSQL stores marketplace records and revocable sessions across devices and deployments. Browser storage holds a display preference only.

## Configure the pilot

1. Create a dedicated production project at https://supabase.com/dashboard/new. Record the project URL, publishable key and secret key under Project Settings → API Keys/Connect. Enable the Data API with the public schema exposed. Use the modern secret key on the server.
2. In SQL Editor, create a query, paste **supabase/001_pilot.sql** and run the complete file. It creates the marketplace table, private session and rate-limit tables, and restricted functions. The old Sites project had zero published versions. Production starts empty and imports no fictional sample profiles.
3. In Authentication → Sign In / Providers, enable email/password and Confirm email, disable **Allow new users to sign up**, and disable anonymous sign-ins. Set the minimum password length to 12. Keep registration disabled throughout review. The app also requires a provider-issued invitation for each session.
4. Set Authentication → URL Configuration → Site URL to the production HTTPS origin on Vercel. The built-in invitation and password recovery links are supported. For a branded code-based flow, first configure custom SMTP; then in Authentication → Email Templates, set **Invite user** to the first template below and **Reset password** to the second. Use a dedicated SMTP sender under Auth SMTP settings for delivery to pilot recipients. Configure that sender's DNS verification with its email provider. Never put SMTP passwords in Git.
5. Under Vercel → winconnect → Settings → Environment Variables, add the three required server variables from .env.example for **Production**. SUPABASE_URL is the project origin, SUPABASE_PUBLISHABLE_KEY is the project's publishable key, and SUPABASE_SECRET_KEY is the server secret key. If using previews, use a separate nonproduction Supabase project. Never prefix a secret with a browser-public prefix.
6. In Supabase Authentication → Users → Add user → Send invitation, invite the authorized pilot administrator. Copy the account's UUID into Vercel's **ADMIN_USER_IDS**. It accepts multiple comma-separated UUIDs. A second independent administrator is needed to approve an administrator's own profile or placement. Use adult test accounts while the student privacy and safety review is pending.
7. In Vercel → Deployments, redeploy Production after changing environment variables. If Git is not linked, use Settings → Git → Connect Git Repository → jasperjager1/winconnect, then select main as Production Branch. Keep root directory at the repository root. The checked-in vercel.json defines the build settings.
8. Open the production origin, choose **Accept invitation**, and enter the invited email, emailed code and a new password. Complete your profile. An administrator reviews affiliation before marketplace participation. Invite each additional approved pilot user through Supabase. For a parent and student, verify both profiles, create an invitation in My Family as the parent, enter it as the student, then record consent as the parent.
9. For **Compass AI**, configure OPENAI_API_KEY (and optionally COACH_MODEL). For optional **offer emails**, configure RESEND_API_KEY and WINCONNECT_FROM_EMAIL with a verified sender. Auth emails are sent through Supabase SMTP. AI and transactional email should stay disabled until the operator has reviewed data handling.
10. Confirm acceptance using two approved test accounts in different browsers. Accept an invitation, sign out and in, recover a password, confirm an older session loses access, try cross-family access, submit a listing, approve it, apply, make an offer, accept, verify completion, and reload from another device. Check the Supabase project's backup/retention settings and perform a restore drill before storing student records. Keep public registration closed pending review of privacy, consent, access, data retention/deletion, moderation, supervision, and placement requirements.

### Invite user email template

Subject: Your WinConnect invitation

    <h2>Welcome to WinConnect</h2><p>Local connections. Limitless opportunities.</p>
    <p>Your invitation code is <strong>{{ .Token }}</strong>.</p>
    <p><a href="{{ .SiteURL }}/account?mode=invite">Accept your invitation and set a password</a>.</p>

### Reset password email template

Subject: Reset your WinConnect password

    <h2>WinConnect password reset</h2>
    <p>Your recovery code is <strong>{{ .Token }}</strong>.</p>
    <p><a href="{{ .SiteURL }}/account?mode=reset">Choose a new password</a>. If you did not request this, ignore this email.</p>

## Operation and tests

Use Node 24, npm ci, npm test and npm run build. The project root deploys directly to Vercel. API responses are private and uncached. Requests require same-origin JSON for changes. Sessions use revocable, four-hour, HttpOnly Secure cookies; the database stores their hashes and rejects them after password changes, bans and account removal. The production code includes no sample account or role switcher. Account ownership and administrator checks use verified subject IDs. Application, credit and offer updates use revision-checked PostgreSQL writes with bounded retries. The shared revisioned workspace is intended for a small pilot. On sustained heavy traffic, contention can return a retryable conflict.

GitHub CI runs the workflow suite and applies the migration in disposable PostgreSQL. tests/postgres.sql is exclusively a CI fixture. Run only supabase/001_pilot.sql in a Supabase project. By design, the browser cannot read the shared state table directly. Passwords and verification codes must never be logged.

The operator independently verifies guardianship, organization authority, affiliation, compensation and placement suitability. An invitation, checkbox or automated test alone does not establish these facts.
