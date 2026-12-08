# Assumptions, Limitations, and AS-IS / TO-BE Classification

## 1. AS-IS vs. TO-BE Campaign Verification & Financial Policy

A key requirement of this documentation audit was to verify whether the requested campaign visibility and withdrawal policy is already implemented in the codebase (`AS-IS`) or only proposed (`TO-BE`).

| Business Rule | Code Evidence | Classification |
|---|---|---|
| **Draft campaigns are private** | `campaignController.js` `publicFilter` excludes `status: 'draft'`; `getCampaignBySlug` returns `404` for drafts unless requester is owner or admin. | **AS-IS (Implemented)** |
| **Pending-verification campaigns are publicly visible & accept donations** | `publicFilter` allows `verificationStatus: { $ne: 'rejected' }` with `lifecycleStatus` in `['active', 'goal_achieved']`; `donationController.js` only blocks `['draft', 'suspended', 'terminated', 'cancelled']` and `rejected`. | **AS-IS (Implemented)** |
| **Unverified campaigns cannot withdraw funds** | `withdrawalController.js` checks `['verified', 'emergency_verified'].includes(campaign.verificationStatus)` and returns `403` otherwise. | **AS-IS (Implemented)** |
| **Withdrawal requires both verification AND completion** | `withdrawalController.js` enforces both `isApproved` AND `isCompleted` (`goal_achieved`, `expired`, `completed`, `amountRaised >= fundingGoal`, or `endDate < now`). | **AS-IS (Implemented)** |
| **Rejected or suspended campaigns cannot accept donations** | `donationController.js` checks `isInactive` (`rejected`, `suspended`, `terminated`, `cancelled`, `draft`) and returns `400`. | **AS-IS (Implemented)** |
| **50% / 45% / 5% split applies only to merchandise, not direct donations** | `orderController.js` invokes `calculateRevenueSplit(total)` (`50%` Org, `45%` Manufacturer, `5%` Sayrab). `donationController.js` credits 100% of `amount` to `Campaign.amountRaised`. | **AS-IS (Implemented)** |

Because all six rules are already implemented in the current repository, the diagrams represent them directly as **AS-IS** behavior.

## 2. Known Implementation Limitations Reflected in Diagrams

1. **Simulated Payment Sessions:** `backend/controllers/paymentController.js` generates `mock_session_<timestamp>` responses (`provider: 'mock'`). While `Order` contains `stripeSessionId`/`paymentIntentId` and `webhookRoutes.js` exposes `/webhook/stripe`, no live Stripe SDK or gateway API call is executed.
2. **Client-Side Shopping Cart:** The shopping cart (`frontend/src/utils/cart.js`) is stored in browser `localStorage` under `sayrab_cart_<userId>` rather than a MongoDB `Cart` collection.
3. **Mockup Generation Stub:** `backend/controllers/designController.js` generates deterministic `picsum.photos` seed URLs rather than invoking an external generative image model. Real AI integration is in `geminiTechPackService.js` for tech-pack vision extraction and market quotation estimation.
4. **In-Memory Demo Fallback:** `backend/utils/inMemoryDB.js` and `backend/utils/demoAuth.js` provide an automatic non-persistent fallback when MongoDB is unreachable in development mode.

## 3. Rendering & Validation Status

- Local rendering tools (`mmdc` / Mermaid CLI, `plantuml`, `java`) are not installed in this Windows environment (`where.exe` returned not found for all three).
- Per task instructions ("Do not install new dependencies without asking" and "Do not create fake PDFs or empty image files"), no empty or fake files were placed in `exports/`, and rendering was not performed locally.
- All `.mmd` and `.puml` files were authored with standard, compatible Mermaid and PlantUML syntax and cross-checked for consistent entity names, actors, relationships, and cardinalities across both formats.
