# Index Offensive #11 — Actress × Maker Hubs

## Result

- Eligible actress × maker combinations: **6,042 pages** (hard gate: at least 5 distinct works).
- Data snapshot: **2026-12-18 JST**, read from the current Supabase catalog.
- No database migration was applied.

## Distribution

| Distinct works per actress × maker | Combinations |
| --- | ---: |
| 1 or more | 84,782 |
| 3 or more | 13,866 |
| 5 or more | 6,042 |
| 10 or more | 2,194 |

The read covered 65,540 active regular-work rows and 61,617 listed amateur works connected through confirmed performer matches (101,564 confirmed mapping rows before content-ID deduplication). Regular works use the existing `works.maker` value and the actress-name delimiters used by the integrated actress query. Amateur works use confirmed `standard_actress_name` mappings and the maker names in `raw_item.iteminfo.maker`. Counts deduplicate regular works by work ID and amateur works by content ID within each actress × maker pair. Maker names are trimmed but otherwise retain the catalog's existing identity.

## Page structure and discovery

- Route: `/actress/[name]/maker/[maker]`.
- An actress page lists only qualifying maker combinations. Each combination links directly to its cross hub.
- Each cross hub links back to the actress page and sideways to that actress's other qualifying maker hubs.
- Cross hubs list the matching regular and amateur works using the existing `FanzaStyleWorkCard` and `FanzaAmateurTopCard` price conventions.
- The route returns not found unless the resolved pair still has at least 5 works. Metadata is indexable only for qualifying pairs.
- Cross hub URLs are added to the existing `catalog.xml` sitemap generation. From an actress page, a cross hub is **1 click** away; its works are another click away.

Three qualifying example paths:

1. `/actress/%E5%A4%A2%E4%B9%83%E3%81%82%E3%81%84%E3%81%8B/maker/%E3%82%A8%E3%82%B9%E3%83%AF%E3%83%B3%20%E3%83%8A%E3%83%B3%E3%83%90%E3%83%BC%E3%83%AF%E3%83%B3%E3%82%B9%E3%82%BF%E3%82%A4%E3%83%AB` — 280 works.
2. `/actress/%E4%B8%89%E4%B8%8A%E6%82%A0%E4%BA%9C/maker/%E3%82%A8%E3%82%B9%E3%83%AF%E3%83%B3%20%E3%83%8A%E3%83%B3%E3%83%90%E3%83%BC%E3%83%AF%E3%83%B3%E3%82%B9%E3%82%BF%E3%82%A4%E3%83%AB` — 257 works.
3. `/actress/%E9%B7%B2%E5%B0%BE%E3%82%81%E3%81%84/maker/%E3%82%A8%E3%82%B9%E3%83%AF%E3%83%B3%20%E3%83%8A%E3%83%B3%E3%83%90%E3%83%BC%E3%83%AF%E3%83%B3%E3%82%B9%E3%82%BF%E3%82%A4%E3%83%AB` — 239 works.

## Verification

- `npx.cmd tsc --noEmit`: passed.
- `npm.cmd run build`: passed; Next compiled successfully, completed TypeScript validation, and generated 142 static pages. The new hub route appears as a dynamic route.
- No test suite was added or run.

## Files changed

- `src/lib/catalog/actressMakerHubs.ts`
- `src/components/catalog/ActressMakerHubLinks.tsx`
- `src/components/catalog/ActressDetailPage.tsx`
- `src/app/actress/[name]/maker/[maker]/page.tsx`
- `src/lib/seoSitemap.ts`
- `codex-index-11-report.md`

## Database and runtime note

The implementation reuses existing actress and integrated-actress read paths, so no schema migration is necessary for correctness. The first uncached sitemap generation must calculate eligible pairs across actress profiles and can issue many paged reads; cold-cache latency was not measured in the production runtime. If that becomes a bottleneck, propose an aggregate read-only RPC over regular works plus confirmed amateur performer matches and maker fields, then review and apply that migration separately. No schema change was made here.

## Commit

- Implementation commit hash: pending.
