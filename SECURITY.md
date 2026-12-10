# Security

## Reporting

Email <africanyouthnexus@gmail.com>. Please do not open a public issue for a
vulnerability.

---

## Incident: development credentials published in this repository

**Status: source fixed, live accounts must be deleted, Git history still
exposed.**

### What happened

`supabase/seed.sql` is a development fixture that creates seven accounts on
`@ayn.test` and promotes one of them, `admin@ayn.test`, to the `admin` role.
Until this change it carried the password for all seven **in plain text, in a
header comment**, in a repository that is public on GitHub.

The same fixtures were seeded into the live Supabase project — the eighteen
fictional ambassador profiles that were publicly readable through
`volunteer_directory` came from that run. The accounts that own them were
created in the same transaction.

So for as long as those accounts existed in the live database, **anyone who
read the repository could sign in to the production admin console.** An
`admin` can read member and applicant personal data, approve or reject
applications, and publish content.

The file's own header warned about this ("Delete these accounts before the
site goes live. Anyone with the repo has the password") and the step was never
carried out.

### What was done

1. The password was removed from `supabase/seed.sql` and from
   `supabase/seed_verify.sql`. It is not replaced by another hard-coded value:
   the seed now reads `current_setting('ayn.seed_password')` and aborts if it
   is missing or shorter than twelve characters.
2. The seed refuses to run against any database that contains an account not
   ending in `@ayn.test` — that is, any database with a real user in it. A
   fixture administrator can no longer be created in a live environment by
   accident.
3. `supabase/migrations/20261210120000_remove_demo_content.sql` deletes the
   seeded accounts and their fixture content, and aborts if any survive.
4. `README.md` documents the run-time password contract.

### What is still exposed

**Removing the password from the current revision does not remove it from Git
history.** It is present in commit `60941b7` ("Initial commit"), which is
published. Anyone can still read it with `git log -p`, and GitHub may retain
it in forks, clones, caches, pull requests and the events API.

Treat the password as **permanently compromised**. The only remediation that
matters is that no account accepts it any more:

- Delete the `@ayn.test` accounts (the migration does this).
- If that password was ever reused for anything else — a personal account, a
  database user, another project — change it there too.

#### If you want the string gone from history

This rewrites every commit hash from the first one onward. It is disruptive
and it does not undo the exposure, because the old objects may already exist
in clones and forks. Deleting the accounts is what actually closes the hole;
history rewriting is housekeeping.

Do not run this without deciding to, and tell anyone else with a clone first —
they will have to re-clone.

```bash
# 1. Back up first. This is not reversible in place.
git clone --mirror https://github.com/Blesskimbi/ayn ayn-backup.git

# 2. Rewrite. git-filter-repo is the tool the Git project recommends.
pip install git-filter-repo
# Put the literal password on the left of ==>. Do not commit this file.
echo "$OLD_SEED_PASSWORD==>REDACTED" > /tmp/replacements.txt
git filter-repo --replace-text /tmp/replacements.txt

# 3. Force-push every ref, then have every collaborator re-clone.
git push --force --all
git push --force --tags
```

**Not done here.** It needs the repository owner's explicit decision, it
force-pushes shared history, and the benefit is limited for the reason above.

### Keys: what does and does not need rotating

| Credential | Exposure | Action |
|---|---|---|
| Seeded account password | Published in Git history | **Burned.** Delete the accounts. |
| Supabase **anon** key | Compiled into the JS bundle | **No rotation.** It is designed to be public; every visitor already has it. Row access is enforced by RLS, not by key secrecy. |
| Supabase **service_role** key | Never in the repository, never in the bundle, never in `.env.example` — verified | None |
| Database password | Not in the repository | None |
| Vercel / Supabase access tokens | Not in the repository | None |

The only JWT in the built bundle is the anon key, and its `role` claim is
`anon`. That was checked, not assumed.

---

## Authorization model

Reviewed as part of this incident. The model itself is sound; the problem was
a known password on an account that legitimately held the role.

- **Roles live in `public.profiles.role`**, never in `user_metadata`. User
  metadata is editable by the user it belongs to and is therefore unusable for
  access control. `src/lib/auth.jsx` reads the role from `profiles` only.
- **`private.is_admin()` sits in the `private` schema**, which PostgREST does
  not expose, so it cannot be called over the Data API. `anon` holds no
  EXECUTE on it.
- **Nobody can change their own role.** The `profiles_guard_role` trigger
  rejects a self-change outright, requires `super_admin` to grant or remove any
  staff role, and `admin` for anything else. EXECUTE on the trigger function
  is revoked from `public`, `anon` and `authenticated`.
- **Admin operations re-check server-side.** The RPCs in
  `20261130110209_admin_operations.sql` evaluate their own predicate and raise
  (`'Membership management access required'`) regardless of what the UI
  rendered. The React admin console decides what to *show*; the database
  decides what *happens*.
- **Member PII is not reachable by table grant.** Email, phone and institution
  are revoked from `anon` and `authenticated`; admin reads go through an RPC
  that checks `is_admin()` in its body.

### Residual risks

- Any account that still holds a staff role should be reviewed against the
  people who are supposed to hold one (Supabase → Table editor →
  `public.profiles`, filter `role <> 'member'`).
- `supabase/seed.sql` still creates an `admin` account by design. That is
  correct for a local database and is now blocked everywhere else by the
  guards above.
