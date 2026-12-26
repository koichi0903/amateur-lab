# DA-05 — hero featured / homepage shelf dedup (2026-12-26)

## Result

The local rendered homepage did not reproduce the reported hero-to-shelf duplicate. The current source already reserves both the hero sale-preview IDs and `featuredWork.id` before selecting the four homepage shelves. I made no source-code change because the requested exclusion is already present in this worktree.

## Source mechanism

- `src/app/page.tsx`: `homeShelfReservedIds` is initialized from the existing reserved price-insight IDs, `heroSalePreviewWorks` IDs, and the selected `featuredWork.id`. `uniqueHomeShelf` excludes reserved IDs and adds each selected shelf item to the same set, preserving shelf-to-shelf dedup. This protects the Sale, New, Ranking, and VR shelves from hero featured work.
- The relevant existing implementation was present at the start of this task; it was not introduced in this task's commit.

## Build

- `npm.cmd run build` — passed.
- Next.js compiled successfully, TypeScript completed, and all 144 static pages generated. The existing Sentry `withSentryConfig` deprecation notice was informational.

## Local captures

Production-mode local server: `http://127.0.0.1:3101/` (3101 was free; port 3000 had an unrelated/unverified owner and did not answer the HTTP check). The browser route aborted every request whose method was not GET; 0 non-GET requests were observed.

- PC, viewport 1440 × 1100: `captures-da05/home-pc-1440.png`
- Mobile, viewport 390 × 844: `captures-da05/home-mobile-390.png`

Both captures contain the homepage only and use full-page screenshots at the specified viewport width.

## Rendered dedup check

On both captures, the hero featured card rendered work `/works/22079`, titled “親に隠れて妹とキスだけの約束の生活。「キスだけ…兄妹なんだから…」大人になった妹とキスだけの約束のはずが我慢できず…。久しぶりに帰省したら…2”, at ¥250. Its jacket/title did not appear in the on-sale shelf (“セールの人気順”) or the other catalog shelves in either capture. The on-sale shelf showed separate works (`/works/373496`, `/works/65083`, `/works/27129`). The observed local page therefore had no hero featured / shelf duplicate on PC or mobile.

## Commit

Artifact and capture commit: `4edb55c8c7f8ff3c8ae77e4631db87fac7915110`.

## Unresolved items

- The production collation example (“マジックミラーベアルームNTRエステ” at ¥250) was not present in the local rendered selection, so its production occurrence could not be reproduced or attributed here. No deploy or production operation was performed.
- No source file changed in this task because the requested reservation is already present in the current worktree; the commit contains only this report and the two requested captures.

