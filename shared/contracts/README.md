# Shared application contracts

This folder is the workspace source for the order-status choices and product-price option rules used by all three apps.

Each app keeps an identical copy under its own `src/lib` directory. The copies keep every app buildable and deployable after its folder is separated. App code imports only its local copy; no app imports a sibling or a path outside its root.

After changing a contract, run `node scripts/sync-shared-contracts.mjs`, then `node scripts/verify-shared-contracts.mjs`. The verifier is also available as `npm run test:shared-contracts` from the workspace root.
