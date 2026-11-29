# Payment providers and the COZMC separation

Founder decision, 29 Nov 2026: **Nerdy Birdie** sells guides through traditional payments only; **COZMC** (cozmc.us) is the
Web3-facing platform. Both can sell the same guides, and every approved, verified purchase unlocks access through the **one** Nerdy Birdie
entitlement system.

## Who sells how

| | Nerdy Birdie Gaming Guides (gameguides-nerdy-birdie.live, Android app) | COZMC (cozmc.us) |
|---|---|---|
| Payment methods | Google Play Billing (first release); a website card checkout and Apple StoreKit later, each after approval | Future: native USDC on Algorand, approved ecosystem tokens |
| Wallets, crypto, blockchain | None. No crypto checkout, no wallet connection, no blockchain dependency for customers | All blockchain checkout, wallet-to-account linking and on-chain verification live here |
| Status | Google Play in progress; test store on the test site | **Not built.** Documented only |

## Shared: one entitlement system

- Ownership is a ledger of **verified** purchases and logged grants per account (`src/lib/entitlements/`). Every provider writes its own
  purchase records; the entitlement rule is the same for all, so customers get equivalent guide access and Discord benefits.
- Providers are values of `Store` (today `google_play` and the staging-only `test`). Adding one means: a new `Store` value, a verifier,
  a product id column per store, and its own transaction records. Nothing else in the platform changes.
- **Kept separate per provider:** transaction records (own table or columns, own ids), financial reporting (gross, store/processor fees,
  taxes, refunds and payouts tracked per provider), customer-facing checkout (each in its own app or site), and any blockchain
  infrastructure (COZMC only). Ownership and access permissions stay shared.

## Future COZMC integration requirements

Not built; to be approved, threat-modelled and legally reviewed before any work starts.

1. **Server to server only.** COZMC's backend calls a Nerdy Birdie API (e.g. `POST /api/partners/cozmc/purchases`) authenticated with a
   dedicated credential (mutual TLS or a signed request with a key held only in each backend's environment). No browser or external client
   can call it, and no client, COZMC included, can grant ownership by saying a purchase happened.
2. **Nerdy Birdie verifies the transaction itself.** The request carries the transaction id; our server checks it on the Algorand chain
   (via our own node or indexer provider): asset id (native USDC or an approved token), amount at or above the product's current price,
   receiving address owned by the merchant, enough confirmations/finality, not already used. Only then does `recordPurchase` run, with the
   transaction id as the unique token so one transaction can never unlock twice or for two accounts.
3. **Account linking.** The buyer's Nerdy Birdie account is identified by a short-lived, single-use linking code created while signed in on
   Nerdy Birdie, never by wallet address alone. Wallet-to-account links are stored on the COZMC side; Nerdy Birdie stores only the
   account id, the transaction reference and the provider.
4. **Refunds and reversals** come through the same authenticated API and use `applyStoreEvent`; manual adjustments need an admin and a reason.
5. **Pricing:** COZMC sets token prices; Nerdy Birdie keeps a per-provider minimum per product so an underpaid transaction never unlocks.
6. **Compliance before launch:** storefront rules (Google Play and Apple restrict steering in-app customers to outside payment methods;
   the Android app must not link to or promote COZMC checkout unless the store's rules allow it in that market), accounting for digital
   asset receipts, tax treatment, money-transmission/sanctions screening questions and consumer refund rights. Legal review required.
7. **Token incentives and rewards** stay outside the guide purchase and need their own approval; self-reported progress never earns rewards.

## Google Play (current work)

See `docs/MONETIZATION.md` §3 and `docs/COMMERCIAL_FOUNDATION_M1.md` §9: non-consumable `guide_unlock_001`, server verification with the
Play Developer API, acknowledgement within 3 days, Real-time Developer Notifications + daily reconciliation, never consumed.
