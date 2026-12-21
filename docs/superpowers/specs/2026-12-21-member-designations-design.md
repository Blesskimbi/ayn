# Members, Ambassadors and Volunteers: one profile, two designations

**Date:** 2026-12-21
**Status:** implemented 2026-12-21. The migration is written and
structurally checked but **not yet applied** to the live database.

## Intent and why

AYN's three public groups are currently scattered across pages and tables that
name the same thing differently, so nobody can tell from the site how a person
becomes an ambassador, a volunteer or a registered member, and the same word
means two unrelated things in two places.

The structure AYN wants is simple and was stated plainly:

1. One account is one profile is one member.
2. Membership status is an axis of its own: **free** or **registered**
   (the 5,000 FCFA fee paid and confirmed).
3. **Ambassador** is a designation AYN grants to an existing member.
4. **Volunteer** is a designation AYN grants to an existing member.
5. The two designations are independent: both, either, or neither.
6. Paid status is independent of both.
7. `/members` shows all members. `/ambassadors` and `/volunteers` are filtered
   views of the same profiles, not separate membership systems.

Nothing about registration, payment or approval changes. This is an
organisation problem, not a feature problem.

## Goals

- One underlying member profile behind all three public pages.
- "Ambassador" and "Volunteer" mean two different, independent things, and
  each means only one thing.
- A member's card says what they are at a glance: registered, ambassador,
  volunteer, mentor.
- Granting a designation is an administrator action, not an application.

## Non-goals

- No change to the registration flow, the fee, the payment channels, or the
  approval process.
- No change to the member profile's fields. Country, field of study, bio and
  photo stay exactly as they are and keep coming from the same places.
- No new account type, no second sign-up path.
- The Board of Directors is not a designation and is out of scope: it is
  governance, it is curated, and it stays on the home page as it is.

## Anti-goals

Things that would make this a failure even if it shipped:

- Publishing people who never gave AYN any details to publish.
- Losing the two existing approved profiles (Bless Kimbi, Mafor Remie) or
  their photos, bios and links.
- Making "ambassador" ambiguous again by leaving a second, unrelated
  ambassador concept in place under the same name.
- A member having to re-register, or re-apply, to gain a designation.

## Constraints found in the existing system

Verified against the live database and the migrations, not assumed.

| Fact | Consequence for this design |
|---|---|
| `handle_new_user` inserts into `profiles` only | Signing up does **not** create a member profile |
| Sign-up collects name, email, password, avatar | A free account has **no** country, field of study or bio |
| `members` and `volunteers` are both unique on `user_id` | A designation is already modelled as one extra row per person, not a second account |
| `members.payment_status` is its own column | Paid status is already an independent axis; nothing to build |
| The database blocks creating a volunteer profile without a verified paid membership | "Every volunteer is a member" is already enforced |
| `profiles.role` holds a **single** value and drives staff permissions | It cannot hold two designations; designations must not live there |
| No ambassador designation exists on any account | It has to be added |
| `leadership.kind = 'ambassador'` is a curated list with no accounts behind it | A second, unrelated meaning of "ambassador" that must be reconciled |
| `member_directory` = approved **and** consented only | Shows fewer people than "all members" |

### The knot

Today there is exactly one volunteer/ambassador table, `public.volunteers`, and
the interface calls it both things at once: the dashboard says "Volunteer as an
Ambassador", `/volunteers` is titled "Ambassadors & Mentors", and `is_mentor`
is a flag on top. Meanwhile the four country representatives come from a
hand-written list that has nothing to do with accounts.

So "ambassador" currently names two unrelated things, and "volunteer" and
"ambassador" name one thing. That is the whole of the reported scatter.

## Approaches considered

**A. Split by meaning, keep the data.** Read AYN's own words for each role and
assign the existing table to whichever it actually describes. The volunteer
form offers "facilitate reading or skills sessions, mentor members one-to-one,
contribute design, writing or communications, help coordinate cohorts" — that
is volunteering. The country representatives are described as "the official
representative of AYN in [country], overseeing all AYN activities within the
country" — that is something else entirely. So `volunteers` becomes the
Volunteer designation and keeps its two rows, and Ambassador becomes a new
designation on a member. Costs one migration; loses nothing; makes each word
mean one thing.

**B. One designation table.** Replace `volunteers` with a generic
`designations(user_id, kind)` table. Cleaner on paper, but it throws away the
volunteer-specific columns (occupation, institution, links, `is_mentor`) or
forces them into a jsonb blob, rewrites every policy and RPC that touches
volunteering, and migrates live rows for no behavioural gain. Rejected: it is
a rewrite of a working subsystem to tidy a naming problem.

**C. Relabel only, no database change.** Rename the UI from "Ambassador" to
"Volunteer" and leave the curated ambassador list as the only ambassadors.
Cheapest, and fixes the naming. But it does not give AYN what it asked for:
ambassadors would still not be members with a designation, and `/members`
would still not show all members. Rejected as half the job, though it is a
strict subset of A and lands first.

**Chosen: A.** It is the only option that satisfies all seven rules while
keeping the working registration, payment and approval machinery untouched.

## Decisions

These were AYN's to make and were delegated; each is recorded as my call with
its reason.

**D-1. The existing `volunteers` table is the Volunteer designation.**
Reason: AYN's own description of that role is volunteer work, not country
representation. Consequence: Bless Kimbi and Mafor Remie are **Volunteers**.
They keep their rows, photos, bios and links, and keep appearing on
`/volunteers`. Nothing about them is migrated.

**D-2. Ambassador is a new designation meaning AYN's official representative
in a country.** Reason: that is what AYN's existing ambassador copy says, and
it is the role the four country entries describe. It is granted by an
administrator, never applied for.

**D-3. Ambassadors come from two places, because both must keep working.**
AYN said "they create an account as normal users and it displays on the
members ... or we can add them manually as usual". So:
- a designation on a member account, granted in the admin console, and
- the existing curated entries, for representatives without an account.

`/ambassadors` shows both. The curated list stays exactly where it is.

**D-4. `/members` shows every member profile, free or paid.** Paid status
becomes a badge rather than the price of admission. Reason: AYN stated paid
status is a separate aspect that must not be confused with the designations.

**D-5. An account with no member profile does not appear in any directory.**
Reason, and this is the one place the implementation cannot follow rule 1
literally: sign-up collects only a name, an email, a password and an avatar.
A directory of every account would be a wall of initials with nothing to read
and nothing to filter by, and it would publish people who gave AYN nothing to
publish. The moment someone fills in their details at `/join` they appear.
In practice "all members" means "everyone who has a member profile", which is
everyone the site has anything to show.

**D-6. Mentor stays a flag on Volunteer.** It already is (`is_mentor`), it is
already administered, and nothing AYN said suggests it should become a third
independent designation. It shows as a second badge.

**D-7. Designations do not require a paid membership.** Rule 6 says paid
status is independent. Note that the existing database rule blocks *creating a
volunteer profile* without a verified payment; that rule is about someone
applying for themselves and is left alone. An administrator granting a
designation is a different act and is not gated on the fee.

## The shape

```
                       ┌─────────────────┐
   sign up  ─────────▶ │  profiles       │  name · email · avatar
                       └────────┬────────┘
                                │ user_id
   fill in /join  ─────────────▶├─────────▶ members      country · field · bio · photo
                                │                        payment_status  ── "Registered" badge
                                │                        is_ambassador   ── "Ambassador" badge
                                │
   admin accepts volunteer ────▶└─────────▶ volunteers   occupation · institution · links
                                                         is_mentor       ── "Mentor" badge

   curated, no account                      leadership   board + country reps added by hand
```

Pages, all reading the same member profiles:

```
/members      every member profile, with badges
/ambassadors  members with is_ambassador  +  curated entries
/volunteers   members with an approved volunteer profile
home          Board of Directors (curated, unchanged)
```

## What gets built

**Database — one migration, additive only.**

- `members.is_ambassador boolean not null default false`, plus
  `admin_set_member_ambassador(p_id, p_is)` guarded by `can_manage_members()`,
  and the column added to the existing owner-cannot-write guard trigger.
- `member_directory` widened: every member profile rather than approved +
  consented only, with `is_paid`, `is_ambassador`, `is_volunteer` and
  `is_mentor` derived by joining `volunteers` on `user_id`. `user_id` itself
  is never exposed.
- `volunteer_directory` unchanged.
- No table is dropped, no row is rewritten, no column is removed.

**Frontend.**

- `/members`: badges on each card; filters for country, ambassadors, mentors.
- `/volunteers`: relabelled from "Ambassadors & Mentors" to Volunteers. Same
  data, same route, same profile pages.
- `/ambassadors`: curated entries plus designated members.
- Copy: "Volunteer as an Ambassador" becomes "Volunteer with AYN" on the
  dashboard, the nav and the Get Involved section.
- Admin: a "Make ambassador" / "Remove ambassador" toggle beside the existing
  mentor and visibility toggles.

**Explicitly not touched:** `/join`, the fee, the payment channels, the
instalment work, the approval RPCs, the board section, member profile fields.

## Left to the builder

- Badge order and wording on a card, as long as registered, ambassador,
  volunteer and mentor are each distinguishable.
- Whether the ambassador filter on `/members` is a chip or a dropdown.
- Whether `/ambassadors` renders curated entries and designated members in one
  grid or two bands.
