# Deploying Spill It

Nothing here has been run against a real hosted project. The steps come from the code and from the Supabase documentation as of December 2026. Dashboard labels change, so check them as you go.

You need:

- a Supabase project (choose a region near your players; for India, Mumbai);
- an email sending service with SMTP details, and a sender address on a domain you control;
- a host that runs Next.js on Node. The steps below use Vercel;
- the public address the app will have, for example `https://your-app.vercel.app`. HTTPS is required: browsers allow the microphone only on HTTPS.

Cost and plan limits are in `docs/ARCHITECTURE.md` §12. **Vercel's Hobby plan is for non-commercial use: do not switch gift requests on while on it.**

## 1. Database

From this folder:

```bash
pnpm install
pnpm supabase login
pnpm supabase link --project-ref <project-ref>
pnpm supabase db push --remote --dry-run   # shows what will be applied
pnpm supabase db push --remote
```

This creates the tables with row level security, takes away the browser keys' access, and creates the private `audio` storage bucket. It also adds a trigger on `storage.objects` that stops an upload link being used after its recording is finished or deleted. Supabase allows triggers on that table; this has been run locally only, so check that the push reports no error. Push new migrations before deploying the code that needs them.

Load the questions, without the demo group. Copy a pooler connection string from the dashboard's **Connect** dialog and percent-encode special characters in the password:

```bash
DATABASE_URL='<connection string>' node scripts/seed.mjs --questions-only
```

It should print `Questions:` followed by 200 or more. Run it again whenever `supabase/seed/questions.json` changes: questions no longer in the file, or reworded, stop being asked.

Do not use `supabase config push`. `supabase/config.jsonc` holds local settings, including rate limits far too high for a public site.

## 2. Sign-in

In the Supabase dashboard, under **Authentication**:

1. **Sign In / Providers**: allow new users to sign up, turn on **anonymous sign-ins**, keep the **Email** provider on.
2. In the Email provider settings: turn **Confirm email** on, set the **OTP length to 6** and the **OTP expiry to 3600 seconds**. With Confirm email off, anyone could attach any address to their account without receiving a code.
3. **URL Configuration**: set **Site URL** to your public address, and add `<that address>/auth/callback` under **Redirect URLs**.

### Google sign-in (optional)

The button appears by itself once the provider is on.

1. In [Google Cloud Console](https://console.cloud.google.com/auth/clients), create a **Web application** OAuth client. Authorised JavaScript origin: your public address. Authorised redirect URI: the callback shown on Supabase's Google provider page.
2. In Supabase, **Sign In / Providers → Google**: paste the client ID and secret and enable it. Leave **manual linking off**: with it on, a crafted address can tie a stranger's Google account to someone else's login.
3. In Google's **Branding** page give the links to `/privacy` and `/terms`, then publish the app (**Audience → Publish**). Until then only listed test users can sign in.
4. Leave every other provider off. The `gitlab` entry in `supabase/config.jsonc` is a stand-in for the local tests only.

## 3. Email sender (required)

Supabase's built-in sender only delivers to your own team, a couple of messages an hour, and free projects cannot edit its templates. Set up your own first.

1. **Authentication → SMTP Settings**: enable custom SMTP and enter the host, port, user, password, sender address and sender name (`Spill It`) from your email service.
2. Publish the SPF, DKIM and DMARC records your email service gives you, so that codes don't land in spam.
3. **Authentication → Rate Limits**: raise "emails sent per hour" from the default of 30 to what your sender allows.
4. **Authentication → Email Templates**: for **each** of *Confirm sign up*, *Magic link or OTP* and *Change email address*, set the subject to `Your Spill It code` and paste the contents of `supabase/templates/code.html`. The templates must show `{{ .Token }}` and contain no link: the app only accepts a typed code.

Test it after deploying: add your email in **Settings → Save my account**, then use it to sign in on another device.

## 4. Abuse limits

1. **Authentication → Rate Limits**: anonymous sign-ins default to 30 an hour per IP address. Friends often share an address, so consider raising it, but only with the CAPTCHA below switched on.
2. CAPTCHA (recommended):
   1. In Cloudflare, create a Turnstile widget for your domain. Note the site key and secret key.
   2. Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` on the host and deploy.
   3. Only then, in Supabase **Authentication → Bot and Abuse Protection**, enable CAPTCHA protection, choose Turnstile and enter the secret key. In the other order, nobody can join in between.

## 5. The app

Import the repository into Vercel (the project root is this folder) and add these variables for Production:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL, from the **Connect** dialog |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Settings → API Keys**, publishable key |
| `SUPABASE_SECRET_KEY` | **Settings → API Keys**, secret key. Server only |
| `DATABASE_URL` | **Connect** dialog, **Transaction pooler** string (port 6543) |
| `APP_URL` | Your public address, exactly, with no trailing slash |
| `TOKEN_SECRET` | `openssl rand -base64 32`. Changing it later only voids teaser guesses not yet claimed |
| `GIFT_REQUEST_ENABLED` | `false` |
| `OWNER_WHATSAPP` | Leave empty until gift requests are on. Country code and number, digits only |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Only if using the CAPTCHA |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1`, so the build uses the pnpm version in `package.json`. An older pnpm can skip FFmpeg's download |

`TURNSTILE_SECRET_KEY` goes into Supabase, not the host.

`NEXT_PUBLIC_` values are built into the pages, so redeploy after changing one.

Settings to check:

- Function region near the database. `vercel.json` sets Mumbai (`bom1`); change it if your database is elsewhere.
- Node 22 or newer.
- Audio conversion runs FFmpeg inside the upload route. `pnpm-workspace.yaml` lets `ffmpeg-static` download its binary during install, and a local production build includes it in that route. This has not been tried on Vercel, so record a clip right after deploying.

There is no worker and no cron job. Rounds are settled when somebody opens the app.

### On another host

Rate limits use the caller's address from `x-real-ip`, or else the first entry of `x-forwarded-for`. Vercel sets these itself. Behind your own proxy, make it **overwrite** both with the real address; if it passes on what the caller sent, the limits can be walked around.

## 6. Check the live site

```bash
pnpm check:live https://<your-address>
```

It only reads. It prints a PASS or FAIL line for each check and exits non-zero if one fails: the home page is 200 with `Spill It` in the title, `/api/test/clock` is 404, and the `Content-Security-Policy` and `Strict-Transport-Security` headers are there. The same checks by hand:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://<your-address>/api/test/clock   # must print 404
curl -sI https://<your-address>/ | grep -i -E 'content-security|strict-transport'
```

Then, on real phones (an iPhone and an Android):

1. Create a group, record a first answer by voice.
2. Send the group link over WhatsApp. The preview shows the group, the question and no answer.
3. Open the link on the second phone, listen, guess and join.
4. Save an email on one phone and sign in with the code on another.

## Later

**New release with a database change:** `pnpm supabase db push --remote`, then deploy.

**Gift requests:** move to a plan that allows commercial use, set `OWNER_WHATSAPP` and `GIFT_REQUEST_ENABLED=true`, redeploy. The app takes no payments.

**Numbers:** run `supabase/queries/funnel.sql` in the Supabase SQL editor.

**Clean-up**, now and then, in the SQL editor. The first removes logins that hold no seat and never will: anonymous ones that never joined, and ones left by an unfinished Google trip or a sign-up the app did not make (Supabase keeps them for ever otherwise); the second removes old rate limit counters:

```sql
delete from auth.users u
where u.created_at < now() - interval '30 days'
  and not exists (select 1 from public.identities i where i.auth_user_id = u.id);

delete from public.rate_limits where window_start < now() - interval '2 days';
```

Do not use the broader query in Supabase's guide that deletes every old anonymous user: here that would delete people's seats.

**Before real users:** the privacy and terms pages are drafts that need a legal review.
