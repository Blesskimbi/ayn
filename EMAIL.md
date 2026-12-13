# Authentication email — branding and delivery

How the AYN sign-up confirmation email is built, who sends it, and what has to
be set by hand in the Supabase and Resend dashboards.

```
supabase/templates/confirmation.html   the branded email (source of truth)
supabase/config.toml                   wires it into `supabase start` (local only)
```

Nothing in this repository holds an SMTP password or API key, and nothing
needs to: the credential lives in the Supabase dashboard, which is the only
place that sends these emails.

## What the template is

A single self-contained HTML email, 600px, table-based so it survives Outlook,
with a mobile breakpoint at 600px that drops the padding and makes the button
full width. Brand colours come from the official logo — purple `#5B2D8E`,
orange `#F47920`, green `#3A8C3F` — and the logo is loaded over https from the
live site, `https://africanyouthnexus.org/img/ayn-logo.jpeg`, because email
clients cannot read anything local. If that path ever moves, the email breaks
silently; the alt text carries the organisation name so it still reads.

The CTA fill is `#b35309`, not `#F47920`. White on the brand orange is 2.76:1
and fails WCAG AA — the same reason `.btn--crimson` in `app/src/styles.css`
uses the darker tone.

### The one line you must not change

```html
<a href="{{ .ConfirmationURL }}">Verify My Email</a>
```

`{{ .ConfirmationURL }}` is Supabase's own verify link. It carries the
one-time token **and** the `redirect_to` the app asked for in
`authRedirectTo()` (`app/src/lib/api.js`), which is how a confirmed user lands
back on `/auth/callback?next=/profile` and gets a session. Replacing it with a
hand-built URL, or routing it through a frontend of our own, breaks
confirmation. The template also prints the same URL as copy-paste text for
clients that strip buttons.

`{{ .Email }}` is the only other variable used, in the security note. Supabase
also exposes `{{ .SiteURL }}`, `{{ .Token }}`, `{{ .TokenHash }}` and
`{{ .RedirectTo }}` if a future template needs them.

## Local development

`supabase start` reads `config.toml` and renders the real template into
Inbucket at <http://127.0.0.1:54324>, so a local sign-up shows exactly what a
real one receives. No mail leaves the machine.

> **Do not run `supabase config push`.** It has no dry-run and it would
> overwrite the hosted project with the local values in `config.toml` — the
> site URL would become `http://127.0.0.1:3000` and email confirmations would
> be switched off in production. The hosted project is configured through the
> dashboard only.

To eyeball the template without Docker, open
`supabase/templates/confirmation.html` in a browser; the `{{ … }}` variables
show as literal text but the layout renders. For a realistic preview,
substitute them first:

```bash
python -c "s=open('supabase/templates/confirmation.html',encoding='utf-8').read(); \
open('preview.html','w',encoding='utf-8').write(s.replace('{{ .ConfirmationURL }}','https://example.com/verify').replace('{{ .Email }}','you@example.org'))"
```

(`preview.html` is scratch — delete it, don't commit it.)

---

# Manual setup

Three dashboards, in this order. Steps 1 and 2 are one-time.

## 1. Resend — verify the sending domain and mint an API key

<https://resend.com>

1. **Domains → Add Domain.** Use a subdomain dedicated to transactional mail,
   `mail.africanyouthnexus.org` or `auth.africanyouthnexus.org`, rather than
   the apex. A subdomain keeps the apex's reputation separate and is what
   Supabase recommends for auth mail.
2. Resend shows the **DNS records** to add — an MX and a TXT for SPF, a TXT
   for DKIM, optionally a DMARC TXT. Add them wherever the domain's DNS is
   hosted (the records are shown only once per domain in the UI, but can be
   re-read from the domain's page at any time).
3. Wait for the domain to read **Verified**. Until it does, Supabase will
   connect and then every send will fail.
4. **API Keys → Create API Key.** Permission: *Sending access*. Scope it to
   the verified domain. **Copy it now** — Resend shows the value once.
   Treat it as a password: it goes into the Supabase dashboard and nowhere
   else. Not into `.env`, not into Vercel, not into this repository.

## 2. Supabase — point Auth at Resend

Dashboard → project **africanyouthnexus** (`florlsabrjgzqfuztewb`) →
**Authentication → Emails → SMTP Settings** → *Enable Custom SMTP*.

| Field | Value |
|---|---|
| Sender email | `noreply@mail.africanyouthnexus.org` — must be **on the domain verified in step 1** |
| Sender name | `African Youth Nexus` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` (literally the word; it is not an email address) |
| Password | the Resend API key from step 1 |

Port `465` is implicit TLS. Resend also accepts `587` and `2587`
(STARTTLS) and `2465`; use `587` if 465 is blocked. Port `25` is not usable.

Save. The dashboard then raises the auth email rate limit from 2/hour to
**30/hour** — check **Authentication → Rate Limits** and raise it further if a
launch push is expected, since every sign-up, resend and password reset counts
against it.

## 3. Supabase — paste the branded template

**Authentication → Emails → Templates → Confirm signup.** The editor is
unlocked now that custom SMTP is on.

| Field | Value |
|---|---|
| Subject | `Welcome to African Youth Nexus – Confirm Your Email` |
| Message body | the entire contents of `supabase/templates/confirmation.html` |

Paste the file verbatim, `<!DOCTYPE …>` and all. Save.

**The dashboard is a copy, not a link.** Editing the file in this repository
does not change what Supabase sends — repeat this paste after every edit.

While on that screen, confirm **Authentication → URL Configuration** still
reads as documented in `README.md`: Site URL `https://africanyouthnexus.org`,
with `/auth/callback` entries on the redirect allow-list. The email's link
honours those; if they are wrong the confirmation lands on the wrong host.

## 4. Test

With a **new** address — never an existing member's, and never by deleting a
real user:

1. Sign up at <https://africanyouthnexus.org/signup>.
2. The email should arrive within seconds. Check:
   - subject reads *Welcome to African Youth Nexus – Confirm Your Email*;
   - sender shows as *African Youth Nexus*, not `noreply@mail.supabase.io`;
   - the logo loads (Gmail blocks remote images for unknown senders on first
     contact — "Display images below" should restore it);
   - heading, body copy, the orange **Verify My Email** button and the green
     security note all render;
   - it is readable on a phone — the button goes full width, nothing scrolls
     sideways. Gmail on Android and Mail on iOS are the two that matter most
     for this audience.
3. Click **Verify My Email**. It should land on
   `https://africanyouthnexus.org/auth/callback`, establish a session and
   redirect to `/profile`. A landing on `localhost:3000` or a
   `requested path is invalid` error means the URL Configuration allow-list is
   the problem, not the template.
4. Copy-paste the fallback link in a second browser to confirm it behaves the
   same. (Use a second test account — the link is single-use.)
5. Regression check, same session: sign out, sign in with the test account,
   then run `/forgot-password` and confirm the recovery mail still arrives
   (it now goes through Resend too, with Supabase's **default** template —
   branding it is a separate job, see below).
6. Delete the test account afterwards from **Authentication → Users**, and
   only that one.

If nothing arrives, **Resend → Logs** shows whether Supabase handed the
message over; if Resend never saw it the SMTP credentials are wrong, and
Supabase's **Logs → Auth** will say so.

## Still on Supabase's default styling

Only *Confirm signup* has been branded. The other templates —
**Magic Link**, **Reset Password**, **Change Email Address**, **Invite** —
still send Supabase's plain default. `/forgot-password` uses Reset Password,
so that is the next one worth doing: copy
`supabase/templates/confirmation.html`, change the heading, body and button
label, keep `{{ .ConfirmationURL }}`, and save it alongside as
`recovery.html`.
