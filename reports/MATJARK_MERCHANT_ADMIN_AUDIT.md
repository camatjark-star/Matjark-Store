# Matjark Merchant and Admin Audit

**Audit date:** 2026-12-21

## Inventory

The App Router inventory contains 25 merchant page files and 44 admin page files, plus shared layouts and APIs. Shared access uses merchant/admin context helpers; scoped staff permissions are checked on the server and staff permission grants are queried through the database RPC.

## Findings

- Merchant and admin layouts have separate navigation and role contexts while the storefront frame hides its storefront chrome on dashboard routes.
- Product edit, inventory, order, finance, settings, and staff paths were inventoried. Existing actions generally bind IDs to current vendor or required admin permission; this report does not claim each action was exercised at runtime.
- Shipping admin exposes delivery zones and settings. The delivery mode setting is added in the current worktree; in single-order mode general zones apply, while the explicit per-store mode keeps per-store zones.
- Notification reads in the shared notification bell are two distinct needs (latest items and unread count), issued concurrently and scoped by user ID. Realtime/poll fallback is retained.

## Not verified

Merchant cross-store reads/updates, staff permission denial, admin mutations, and settings persistence were not run because there was no verified isolated Supabase backend. No admin/merchant production writes were attempted.
