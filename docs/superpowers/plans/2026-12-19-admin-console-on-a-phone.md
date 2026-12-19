# Admin Console On A Phone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Below 768px, every row in the admin console becomes a card with its action reachable without sideways scrolling, and the tab strip wraps instead of scrolling.

**Architecture:** CSS-only card mode written once against `.admin-table`, so all four admin tables inherit it. The table markup is unchanged apart from a `data-label` on each `<td>`, which is what the card lines display. Desktop rendering is untouched because every rule lives inside `@media (max-width: 767px)`.

**Tech Stack:** React 18 + Vite, plain CSS. No test runner in this project (`app/package.json` has no `test` script), so each task is verified by a grep assertion that fails before the change and passes after, plus `npm run build`.

**Spec:** `docs/superpowers/specs/2026-12-19-admin-console-on-a-phone-design.md`

## Global Constraints

- Phone breakpoint is `max-width: 767px`, matching `styles-mobile.css`.
- Brand tokens only, from `app/src/styles.css`: `--orange`, `--purple`, `--line`, `--text`, `--panel`, `--white`. No new colours.
- Square corners: `--radius` is `0` and `styles-mobile.css:262-263` already forces `border-radius: 0` on admin furniture.
- No change to any RPC, RLS policy, database column, or button behaviour.
- Tap targets at least 44px high on row actions and tabs.
- Desktop (≥768px) output must be byte-identical in behaviour to today.

## Review Focus

Checks the spec implies but no obvious task step covers. Each is pinned to a task below.

1. **The Fee cell only exists for members** (`Admin.jsx:782`, inside `{!isVolunteer && …}`). Its label must not appear on the Ambassadors card, where the column does not exist. — Task 1.
2. **The actions cell must not grow a label.** `<td className="admin-actions">` holds a button, not a field; a "Actions" label above it would be noise. — Task 1.
3. **Long emails overflow a 390px card.** `grace.mbeki.longname@university.example.edu` must wrap, not push the card sideways. — Task 1.
4. **The Staff role `<select>`** (`Admin.jsx:1230`) must stay full-width and tappable in card mode, not squeeze into a label/value row. — Task 2.
5. **An empty value leaves a dangling label.** Cells already fall back to `n/a`, but `consent_public` renders `Yes`/`No` and `r.country` can be blank; a card line with a label and nothing after it must still read correctly. — Task 1.

---

### Task 1: Card mode, the Applications table, and the tab strip

**Files:**
- Modify: `app/src/styles-admin.css` (the `@media (max-width: 767px)` block at line 136)
- Modify: `app/src/pages/Admin.jsx:770-791` (the Applications `<td>`s)
- Verify: no test file; commands below

**Interfaces:**
- Consumes: nothing.
- Produces: the `.admin-table` card-mode CSS contract that Task 2 relies on — every `<td>` carries `data-label="<its column header>"`, and a `<td>` with class `admin-actions` is exempt and renders full width.

- [ ] **Step 1: Write the failing check**

Run this; it is the assertion for this task.

```bash
cd "C:/Users/HP/Downloads/dorothyandceciliamf.org"
grep -c 'data-label' app/src/pages/Admin.jsx
grep -c 'admin-table card mode' app/src/styles-admin.css
```

- [ ] **Step 2: Run it to verify it fails**

Expected: both commands print `0`.

- [ ] **Step 3: Add `data-label` to the Applications cells**

In `app/src/pages/Admin.jsx`, each `<td>` between lines 770 and 789 gets a `data-label` whose value is exactly its `<th>` text from lines 757-763:

| Line | Cell | `data-label` |
|---|---|---|
| 770 | name + mentor badge | `Name` |
| 776 | email | `Email` |
| 777 | country | `Country` |
| 778 | occupation / field | `{isVolunteer ? 'Occupation' : 'Field'}` |
| 782 | fee chip (members only) | `Fee` |
| 788 | consent_public | `Public` |
| 789 | status chip | `Status` |

Line 790, `<td className="admin-actions">`, gets **no** `data-label` (Review Focus 2). Line 782 is already inside `{!isVolunteer && …}`, so its label cannot leak onto the Ambassadors card (Review Focus 1).

- [ ] **Step 4: Add card mode to `app/src/styles-admin.css`**

Inside the existing `@media (max-width: 767px)` block, add a section commented `/* admin-table card mode */` that:

- hides `.admin-table thead`;
- makes `.admin-table`, `tbody`, `tr`, `td` display as blocks;
- gives `.admin-table tr` a card treatment: `background: var(--white)`, `border: 1px solid var(--line)`, `border-left: 3px solid var(--orange)`, padding, and `margin-bottom: 12px`;
- renders each `td` as a two-part line — `display: flex`, `justify-content: space-between`, `gap: 12px`, a top border except on the first cell — with `td::before { content: attr(data-label); }` styled as the label: `font-weight: 700`, `color: var(--text)`, `font-size: 13px`, `flex: 0 0 auto`;
- gives the value side `text-align: right`, `min-width: 0`, and `overflow-wrap: anywhere` so long emails wrap (Review Focus 3);
- exempts `.admin-table td.admin-actions`: no `::before`, `display: block`, `padding-top: 12px`, and its `.btn` set to `width: 100%` and `min-height: 44px`;
- cancels the sideways-scroll styling this replaces — `.admin-table th, .admin-table td { white-space: normal; }` — which overrides `styles-mobile.css:213-216`.

A cell whose value is empty still renders its label and an empty right side, which reads as "field, blank" (Review Focus 5); no special case needed.

- [ ] **Step 5: Make the tab strip wrap**

In the same media block, change `.admin-tabs` to `flex-wrap: wrap` with `overflow: visible`, and give `.admin-tab` `min-height: 44px`. This overrides `styles-mobile.css:217-218`, which sets `overflow-x: auto; flex-wrap: nowrap`. Check the cascade order: if `styles-mobile.css` loads after `styles-admin.css`, make the override live in `styles-mobile.css` instead rather than adding `!important`.

- [ ] **Step 6: Run the check and the build**

```bash
grep -c 'data-label' app/src/pages/Admin.jsx          # expect 7
grep -c 'admin-table card mode' app/src/styles-admin.css   # expect 1
npm run build --prefix app
```

Expected: counts as noted, build ends with `[prerender] … route(s) prerendered`.

- [ ] **Step 7: Look at it at 390px**

Start the dev server (`npm run dev --prefix app`), open `/admin` in a 390px-wide window, sign in as staff, open Members then Ambassadors. Confirm: no horizontal scrollbar; every row's **Review** button full width and reachable without sideways movement; all eight tabs visible without swiping; the Fee line absent on Ambassadors cards.

- [ ] **Step 8: Commit**

```bash
git add app/src/pages/Admin.jsx app/src/styles-admin.css app/src/styles-mobile.css
git commit -m "Admin lists read as cards on a phone"
```

---

### Task 2: The remaining three tables

**Files:**
- Modify: `app/src/pages/Admin.jsx` — Content and people (1074-1081), Registrations (1149-1152), Staff and roles (1227-1230)

**Interfaces:**
- Consumes: the card-mode contract from Task 1. No CSS changes here; the rules are already generic to `.admin-table`.
- Produces: nothing for later tasks.

- [ ] **Step 1: Write the failing check**

```bash
cd "C:/Users/HP/Downloads/dorothyandceciliamf.org"
grep -c 'data-label' app/src/pages/Admin.jsx
```

- [ ] **Step 2: Run it to verify it fails**

Expected: `7` — Task 1's cells only, so the other three tables are still unlabelled.

- [ ] **Step 3: Label the Content and people cells (1074-1081)**

Headers are dynamic (`cfg.fields[0].label`, `cfg.fields[1]?.label`, then `Published`). Use the same expressions as the `<th>`s at 1065-1067 for the first two labels and `Published` for the third. The `admin-actions` cell at 1081 stays unlabelled.

- [ ] **Step 4: Label the Registrations cells (1149-1152)**

Labels `Event`, `Name`, `Email`, `Registered`, matching the `<th>`s at line 1144.

- [ ] **Step 5: Label the Staff cells (1227-1230)**

Labels `Name`, `Email`, `Last signed in`, `Role`, matching line 1220. The `Role` cell contains a `<select>`: add `.admin-table td select { width: 100%; min-height: 44px; }` to the card-mode block so it stays tappable rather than being squeezed by the label (Review Focus 4).

- [ ] **Step 6: Run the check and the build**

```bash
grep -c 'data-label' app/src/pages/Admin.jsx    # expect 18
npm run build --prefix app
```

Expected: `18`; build passes.

- [ ] **Step 7: Look at it at 390px**

As a super admin, open Content, Team & ambassadors, Registrations and Staff & roles at 390px. Confirm no horizontal scrollbar on any of them, that Publish/Edit/Remove buttons are reachable, and that the role dropdown is full width and opens.

- [ ] **Step 8: Commit**

```bash
git add app/src/pages/Admin.jsx app/src/styles-admin.css
git commit -m "Card mode for the content, registrations and staff tables"
```
