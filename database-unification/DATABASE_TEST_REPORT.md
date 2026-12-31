# Database and Application Test Report

## Latest local-supplier visibility fix — 2026-12-31

| Project / check | Result |
|---|---|
| Matjark TypeScript | Passed |
| Matjark ESLint for changed files | Passed |
| Matjark production build | Passed |
| Matjark `/products` and `/store` smoke requests | Passed; the affected product rendered in both responses |
| Matjark supplier image optimizer request | Passed; HTTP 200 with an image response |
| Matjark-Control TypeScript | Passed |
| Matjark-Control ESLint for changed admin pages | Passed |
| Matjark-Control local supplier unit tests | Passed, 22/22 |
| Matjark-Control production build | Passed |
| PGlite production-schema harness for 0153-0155 | Passed, including the catalog-admin mapping policy |

Read-only production checks found that the affected supplier source, active canonical local store, category, platform product, and mapping are linked correctly. `is_local_platform_product_public()` returned true, and an anonymous REST request returned the product. The false Control status came from RLS on `local_dropship_platform_store_products`: the table had an authenticated SELECT grant but no policy rows. Control now uses its server-only admin client for this admin-only visibility check. Migration 0155 adds the catalog-admin/super-admin policy and remains unapplied.

## Database checks not run

- Supabase pgTAP (`supabase test db`) was not run because Docker is unavailable in this environment.
- No production SQL, migration push, migration repair, or database write was performed.
- The linked migration list matches local and remote through 0154; 0155 is local-only in all three projects.
- No authenticated browser session was available to replay the Control form action end to end. The product itself was verified through anonymous REST and the running Matjark pages; the mapping row was read with the Control service role.
- Driver application code was unchanged in this fix; its migration copy was created but no Driver build was rerun.
