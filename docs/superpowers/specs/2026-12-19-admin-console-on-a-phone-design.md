# The admin console on a phone

**Date:** 2026-12-19
**Size:** small change
**Status:** approved 2026-12-19
**Plan:** `docs/superpowers/plans/2026-12-19-admin-console-on-a-phone.md`

## Why

AYN's second administrator does not have a laptop. Everything they do, they will
do from a phone. The console at `/admin` was built table-first, so today that
means swiping sideways to reach the button they came for.

## What the job actually is

Read from `app/src/pages/Admin.jsx`. The administrator's work is a review loop:

| Section | What they do there |
|---|---|
| Members | Approve, Reject, Suspend, Confirm payment, "Can't match this payment", Show/Hide in directory, edit details, email applicant |
| Ambassadors | Approve, Reject, Suspend, Make/Remove mentor |
| Messages | Read, mark handled |
| Content, Team | Create, edit, publish/unpublish, delete |
| Registrations, Staff | Read; assign roles (super admin only) |

The decisions all live in a panel that opens from a list. That panel already
stacks to one column under 900px (`styles-admin.css:310`), so it is close to
fine on a phone. **The lists are the problem, not the review panel.**

## The problem, precisely

Four tables share `.admin-table` inside `.admin-table-wrap`:

| Line | Table | Columns |
|---|---|---|
| 754 | Applications (members and ambassadors) | 8 |
| 1062 | Content and people | 4 |
| 1142 | Registrations | 4 |
| 1218 | Staff and roles | 4 |

On phones `styles-mobile.css:213-216` sets `white-space: nowrap` and lets the
wrapper scroll sideways. For the Members table that puts Name, Email, Country,
Field, Fee, Public and Status ahead of the **Review button, which is last**. The
administrator swipes past six columns to reach the only control on the row.

Secondary: the tab strip (`admin-tabs`) scrolls sideways too. Both staff
accounts are `super_admin`, so all eight sections are present and five start
off-screen.

## Goals

- Reach any row's action without horizontal scrolling on a phone.
- Status and fee legible at a glance, since those decide what to open.
- The desktop table is unchanged.

## Non-goals

- No change to what the buttons do, to any RPC, or to the database.
- No change to the review panel's contents.
- Not a new "queue" screen (see Approaches, option C).

## Anti-goals

- A second mobile-only component rendering the same rows. Two code paths for
  one list is how the two drift apart.
- Hiding columns on small screens. The information is needed; the layout is
  what is wrong.

## Constraints

- React + Vite, plain CSS, no UI framework. Match the existing files.
- Existing breakpoint language: `max-width: 767px` is the phone breakpoint in
  `styles-mobile.css`; 900px is where the review panel stacks.
- Brand tokens only, from `styles.css`.

## Approaches

Three were drawn as phone mockups and shown in the browser.

**A. One card per row on phones. (chosen)**
The table markup stays; below 768px each `<tr>` becomes a bordered card and each
`<td>` a labelled line, with the action full width at the bottom. One component,
one source of truth, CSS does the work. Fixes all four tables at once.
*Trade-off:* needs a `data-label` on every `<td>` so the cards can show which
field is which.

**B. Keep the table, freeze the name column.**
Smallest diff. The name stays put while the rest scrolls, and the row itself
becomes the tap target. *Rejected:* still sideways scrolling, so the fee and
status an administrator is deciding on are still off-screen.

**C. A queue screen first.**
The phone opens on what needs a decision, with Approve and Confirm fee on the
card. *Rejected for now:* it is the best match for the actual job, but it adds a
screen that does not exist today, and the brief was to fix the existing console.
A keeps the door open: these actions can move onto the cards later.

## The design

1. **Card mode for `.admin-table` under 768px**, in `styles-admin.css`:
   `thead` hidden; `tr` becomes a card with the brand's square corners and a
   `--orange` left edge; each `td` a two-part line showing `data-label` on the
   left and the value on the right; the actions cell full width at the bottom.
   Written once against `.admin-table`, so Applications, Content, Registrations
   and Staff all get it.
2. **`data-label` on every `<td>`** in the four tables, matching its `<th>`.
3. **Undo the nowrap** from `styles-mobile.css:213-216` inside card mode, which
   exists only to make sideways scrolling legible.
4. **Tab strip wraps instead of scrolling** below 768px, so all eight sections
   are visible without swiping. *My call, not discussed:* it is three lines of
   CSS and the same complaint as the tables.
5. **Tap targets at least 44px** on the row action and the tabs.

## What is left to the builder

- Exact card spacing and label width.
- Whether the Applications card shows Email and Country on one line or two.
- Whether `data-label` is added by hand per cell or via a small helper.

## Verification

- `npm run build` passes.
- At 390px wide (iPhone 12/13/14 class) no horizontal scrollbar on any of the
  four tables, and every row action reachable without sideways movement.
- Desktop at 1280px renders the tables exactly as before.
