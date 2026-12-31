# Database Security Audit

**Status:** Static/local review only; not a complete production RLS audit.

## Evidence reviewed

- Prior [`REPORT_AR.md`](../supabase/diagnostics/migration-audit/REPORT_AR.md) reviews selected local supplier tables and states that credentials/token tables are service-role-only, local supplier products are scoped, and local publication functions use `SECURITY DEFINER` with a fixed search path and permission checks.
- Control 0142 contains the central-local product guard and publication functions; Control 0144 checks `is_active_account()` and `catalog.manage`.
- The saved production schema snapshot shows `enforce_product_vendor_category()` as `SECURITY DEFINER SET search_path=public,pg_temp`; its published trigger function has broad EXECUTE ACLs in the snapshot. It is a trigger-only function, but its privileges should be compared with the current live ACL before changing them.
- Matjark and Control migrations contain hundreds of policy/function declarations across history; raw unique-name counts are not equivalent to current policy coverage.

## New local change

Control 0149 is the category-trigger function fix, and the latest CLI output lists version 0149 in the remote ledger; its exact body is not verified against production. Control 0150 creates the variants-mapping table from the 0142 definition, enables RLS, removes anon/authenticated access, and grants table access only to `service_role`. The user's migration list reports 0150 as applied remotely, but the live table and ACLs have not been independently queried after that report. It does not replace the trigger function. The local-product branch in 0149 requires:

- a non-null central `local_store_id`;
- a non-null active platform category;
- no merchant internal-category ID; and
- an exact `local_category_stores.id/category_id` match.

It does not grant a client direct write access or bypass row-level checks on the publishing RPC.

## Not verified

- Current live `pg_policies`, table ACLs, function ACLs, owners, and `proconfig`.
- Whether every SECURITY DEFINER function has a safe `search_path`, authenticated-actor validation, and appropriate EXECUTE grants.
- Current Storage bucket policies and object ownership behavior.
- Customer/merchant/driver/admin access against a fresh local database.

No broad RLS policies were added, loosened, or disabled. Do not infer production security from TypeScript or migration filenames.
