---
date: 2026-05-17
topic: release-timeline-digest
---

# Release Timeline & Personal Digest

## Summary

Add two information-dense views to Updates and Dashboard: a **vertical release timeline** as an alternate view in Updates (toggle alongside the existing list) and a **weekly digest section** in both Dashboard and Updates that surfaces the past week's release activity, repo health signals, and stale-watch warnings across the user's favorites.

---

## Problem Frame

The current Updates page is a flat list of releases — scrollable but timeline-blind. Users who track 20+ repos lose the sense of *when* things shipped and what a given week looked like. Meanwhile, the Dashboard shows static aggregates (counts, charts) but no temporal narrative: there's no way to glance at "what happened this week across my repos" in one place.

A developer managing many favorites needs two complementary views: a chronological scan (timeline) to see release cadence, and a periodic summary (digest) to catch up on what they missed between visits. Neither requires new data sources — release_inbox and favorites already exist.

---

## Actors

- A1. **User**: The GHunter user managing multiple favorited repositories across GitHub/GitLab/Gitee, who wants to see when releases shipped and catch up on activity.

---

## Key Flows

- F1. **View Release Timeline**
  - **Trigger:** User clicks timeline toggle on Updates page
  - **Actors:** A1
  - **Steps:** 1. User switches from "List" to "Timeline" view. 2. Releases are regrouped into weekly buckets in descending order. 3. Each week group shows a date header and condensed release cards. 4. User scrolls through weeks, clicks to expand release notes. 5. User can download or mark read from any card.
  - **Outcome:** Releases are scannable by week rather than as a flat chronological list.
  - **Covered by:** R1, R2, R3, R4, R5, R6

- F2. **View Weekly Digest**
  - **Trigger:** User navigates to Dashboard (digest section) or switches to "Digest" view in Updates
  - **Actors:** A1
  - **Steps:** 1. User opens Dashboard or switches Updates to Digest view. 2. System computes digest from release_inbox plus favorites metadata (last release date, star counts, source). 3. Page renders "This Week's Releases", "Repo Health" indicators, and "Quiet repos" sections. 4. User scans and clicks to drill into specific repos.
  - **Outcome:** User catches up on weekly activity across all favorites in one scan.
  - **Covered by:** R9, R10, R11, R12, R13

---

## Requirements

**[Updates — Timeline View]**

- R1. Updates page header gains a segmented view toggle with two options: "List" and "Timeline". The switch is instant (no API call, only re-renders existing data).
- R2. Timeline view groups release_inbox entries into weekly buckets (`Mon May 11 — Sun May 17`) in descending order, with a sticky week header for each group. Empty weeks between entries are skipped.
- R3. Each release card in timeline view shows: repo name (bold), version tag, platform source badge (GitHub/GitLab/Gitee badge), time-relative timestamp (e.g. "2d ago"), and an unread indicator dot.
- R4. Clicking a release card toggles expansion of its release notes body (same collapse behavior as list view). "Show more / Show less" applies to long bodies.
- R5. Each card has a Download button that triggers the same platform-aware download logic as the list view.
- R6. Cards auto-mark as read on click (same behavior as list view). The unread count updates accordingly.
- R7. The existing platform filter (`All` / `macOS` / `Windows` / `Linux`) applies to both list and timeline views.
- R8. The selected view mode persists within the session (Svelte state, not persisted to disk). Default is "List" for existing users.

**[Dashboard — Digest Section]**

- R9. Dashboard gains a new card section titled "Week in Review" at the bottom, after the "Recent Activity" section. Only visible when there is at least one release from the past 7 days or one stale repo (no release in 30+ days).
- R10. The "Week in Review" section shows: "This week's releases" — a bullet list of repos that published a release in the past 7 days, each with version tag and source badge.
- R11. "Quiet repos" subsection lists repos with no release for 30+ days (with a descriptive label like "No release for X days"). Stale check: repos whose latest release_inbox entry's `published_at` is older than 30 days.
- R12. Each line item in the digest is clickable, navigating to the repo's detail page within GHunter.

**[Updates — Digest View]**

- R13. Updates page adds a third view option "Digest" alongside "List" and "Timeline", showing the same content as the Dashboard digest section but with a full-page layout.
- R14. The Updates digest view adds a "Star change" indicator for each repo: a one-line delta computed on-render from GitHub API (`/repos/{owner}/{repo}` — compare current star count against stored count in favorites). Shown inline faintly, e.g. "+230 stars this week". Falls back silently on API error.
- R15. Digest views (Dashboard + Updates) are computed on-demand and do not write to the database. Cached in Svelte component state during the session.

**[Shared / Cross-cutting]**

- R16. All new UI surfaces respect existing dark/light theme, and display proper loading, empty, and error states.
- R17. All new UI text is i18n-ready via the existing `t()` system with English and Chinese translations.

---

## Acceptance Examples

- AE1. **Covers R1, R2.** Given a user with 15 favorited repos across GitHub/GitLab, when they open Updates and click the "Timeline" toggle, entries are grouped into weekly buckets. A repo that released this week appears under "Mon May 11 — Sun May 17". A repo that released last month appears under the previous week or month group.
- AE2. **Covers R9, R10.** Given a user with 5 favorited repos, 2 of which had releases this week, when they open Dashboard and scroll to the bottom, they see a "Week in Review" card. It lists only those 2 repos with their version tags. If no releases and no stale repos, the section is absent.
- AE3. **Covers R11.** Given a favorited repo whose latest release was 45 days ago, when the user views the digest, it appears under "Quiet repos" with "No release for 45 days".
- AE4. **Covers R14.** Given a favorited repo with 500 stars at time of favoriting and currently 530, the Updates digest view shows "+30 stars this week". If the API is unreachable, the star change indicator is silently omitted (no error state).

---

## Success Criteria

- Users can visually scan a week's release activity in under 3 seconds with the timeline view.
- The weekly digest surfaces all favorites with new releases in the past 7 days; zero missed releases.
- Dashboard remains responsive: digest section computation does not block rendering of other sections.
- Users unfamiliar with the update can discover the view toggle (List / Timeline / Digest) within one glance at the Updates header.

---

## Scope Boundaries

- **Star history charts / trend visualizations** are not included — the "star change" indicator is a single text delta, not a chart. Project-level trend data belongs in the existing analytics requirements doc.
- **Saved or persisted digest snapshots** are not included — digest is computed on-demand each time the view loads.
- **Email or push notification delivery** of the digest is not included — this is an in-app view only.
- **Tags/labels integration** (e.g., filtering timeline by tag) is not included — tags are tracked in a separate requirements doc and can be layered on later.
- **AI-generated summaries** of release notes are not included.
- **Multi-repo comparison** is not included.
- Release timeline does not modify the existing `release_inbox` or `release_reads` table schema — it is purely a view transformation.

---

## Key Decisions

- **Timeline as view toggle, not separate page**: Keeping it as a toggle on Updates reduces navigation friction and shares all data logic with the existing list view.
- **Digest on both Dashboard and Updates**: Dashboard users see a compact card; Updates users can dive into a full-page version. Same data, different layout density.
- **Star delta computed live**: Rather than storing star snapshots periodically, we compute the delta live when the digest renders. Simpler to implement, at the cost of a one-time API hit per repo with stale favorites. Acceptable because the digest is not a frequently-refreshed page.
- **No new database tables or migrations**: Both features are pure frontend + existing data. Timeline regroups `release_inbox` query results. Digest queries the same table + favorites + live GitHub API. Zero schema changes.

---

## Dependencies / Assumptions

- `release_inbox` table already correctly tracks `published_at`, `repo_id`, `repo_full_name`, `tag_name`, `source` for all favorites after `refreshInbox()` runs.
- `favorites` table already stores `owner`, `full_name`, `stars` (star count at time of favoriting).
- The existing GitHub API adapter's `getRepo()` endpoint returns current star count for star delta computation.
- Marking a release card as read uses the existing `markAsRead()` / `release_reads` mechanism.
