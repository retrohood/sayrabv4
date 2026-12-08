# SAYRAB Actor Definitions

All actors represented in the diagrams are verified directly against `backend/constants/index.js` (`USER_ROLES`), `backend/middleware/auth.js`, and `backend/services/geminiTechPackService.js`.

## 1. Primary Human Actors

| Actor | Backend `role` Enum Values | Capabilities & Portal |
|---|---|---|
| **Guest Visitor** | Unauthenticated (`req.user == null`) | Browses public campaigns, searches/filters campaigns, views campaign details, views merchandise store & products, submits guest donations (`isGuest: true`), registers or logs in. |
| **Fundraiser / Org Leader** | `fundraiser`, `manager`, `org_leader` (`MANAGER_ROLES`) | Accesses Fundraiser Dashboard (`/dashboard`). Creates/submits campaigns, uploads media, generates mockup designs, opens online store & manages products, submits instant quotations, chats with manufacturers, requests withdrawals, submits post-campaign reviews. Restricted from donating (`403`) or purchasing merchandise (`403`). |
| **Donor / Buyer** | `donor`, `customer` (`CUSTOMER_ROLES`) | Accesses Donor Dashboard (`/dashboard`). Donates to eligible campaigns, generates referral links & tracks leaderboard, manages shopping cart (`localStorage`), manages saved delivery addresses, completes merchandise checkout, tracks orders. |
| **Platform Admin** | `admin` | Accesses Admin Portal (`/admin`). Reviews/verifies organizations (`pending`, `verified`, `suspended`), approves/rejects/suspends campaigns, toggles emergency/featured flags, manages users, assigns orders/techpacks/quotations to manufacturers, reviews & marks 50/45/5 payouts as paid, monitors transactions, views reports and notifications, updates platform settings. |
| **Manufacturer** | `manufacturer` | Accesses Manufacturer Portal (`/manufacturer`). Manages manufacturer profile, reviews assigned quotations & submits proposals, accepts/rejects assigned production orders, reviews techpacks, updates sample and bulk production progress, generates shipments with carrier & tracking number, tracks 45% revenue share. |

## 2. External System Actors

| External Actor | Integration Evidence | Role in Diagrams |
|---|---|---|
| **Google Gemini AI Service** | `backend/services/geminiTechPackService.js` (`https://generativelanguage.googleapis.com/v1beta/models`) | Receives garment tech-pack images and context via `fetch`; returns structured JSON specs, embellishment coordinates, and market quotation estimates (falls back to `built_in_garment_engine` if `GEMINI_API_KEY` is missing or fails). |

## 3. Actors Explicitly Excluded (Not Implemented as Separate Roles)

- **Separate Designer / Organization Member Accounts:** Although `USER_ROLES.MEMBER` exists in `constants/index.js` and `Techpack.designer` exists in `Techpack.js`, there is no dedicated Designer portal or independent Organization Member login dashboard; campaign/store/design actions are performed by the Fundraiser role.
- **External Stripe Payment Gateway (AS-IS):** `paymentController.js` currently creates a simulated session (`provider: 'mock'`, `mock_session_<timestamp>`) with no `stripe` SDK dependency in `backend/package.json`. Therefore, payment processing is modeled inside the `SAYRAB System` boundary in AS-IS diagrams.
- **External Courier API / Cloud Storage:** Shipping tracking numbers and carriers (`TCS Logistics`, etc.) are entered manually by manufacturers into `Order` / `SampleProduction`; uploads and mockups store metadata/URLs in MongoDB (`Upload`, `Design`).
