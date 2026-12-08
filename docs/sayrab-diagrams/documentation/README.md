# SAYRAB System Diagrams Documentation

This directory contains the complete set of **35 Mermaid (`.mmd`)** and **35 PlantUML (`.puml`)** system design diagrams for the **SAYRAB Fundraising and Merchandise Platform**, derived directly from the live repository (`backend/models/`, `backend/controllers/`, `backend/routes/`, `backend/services/`, `backend/utils/`, and `frontend/src/`).

## Directory Structure

- `mermaid/` — 35 standalone Mermaid diagram source files (`.mmd`).
- `plantuml/` — 35 matching PlantUML diagram source files (`.puml`).
- `exports/` — Target directory for rendered PDF, SVG, and PNG exports (rendering tools `mmdc`, `plantuml`, and `java` were not installed in the local environment, so no local exports were generated).
- `documentation/` — `README.md`, `diagram_index.md`, `actors.md`, and `assumptions_and_limitations.md`.

## Diagram Catalog (All 35 Diagrams)

| # | Diagram Name | Type | Mermaid Source | PlantUML Source | Module | Actors | Status |
|---|---|---|---|---|---|---|---|
| 1 | System Use Case Diagram | Use Case | `use_case_diagram.mmd` | `use_case_diagram.puml` | All Modules | Guest, Fundraiser, Donor, Admin, Manufacturer, Gemini AI | AS-IS |
| 2 | Conceptual Domain Model | Domain / Class | `domain_model.mmd` | `domain_model.puml` | All Modules | User, Organization, Campaign, Order, Manufacturer | AS-IS |
| 3 | Master Activity Diagram | Activity | `activity_diagram.mmd` | `activity_diagram.puml` | All Modules | Fundraiser, Donor, Admin, Manufacturer, System | AS-IS |
| 4 | Campaign Creation & Verification | Activity | `activity_campaign.mmd` | `activity_campaign.puml` | Campaign | Fundraiser, Admin, System | AS-IS |
| 5 | Donation & Withdrawal | Activity | `activity_donation_withdrawal.mmd` | `activity_donation_withdrawal.puml` | Donation & Finance | Donor, Fundraiser, Admin, System | AS-IS |
| 6 | Merchandise Purchase | Activity | `activity_merch_purchase.mmd` | `activity_merch_purchase.puml` | Merch Store | Buyer/Donor, System | AS-IS |
| 7 | Manufacturer Workflow | Activity | `activity_manufacturer_workflow.mmd` | `activity_manufacturer_workflow.puml` | Manufacturer | Admin, Manufacturer, Fundraiser | AS-IS |
| 8 | High-Level System Flow | System Flow | `system_flow.mmd` | `system_flow.puml` | All Modules | Visitor, Fundraiser, Donor, Admin, Manufacturer, Gemini AI | AS-IS |
| 36 | 3-Tier System Architecture | Architecture | `system_architecture.mmd` | `system_architecture.puml` | All Modules | Client SPA, Express REST API, MongoDB, Gemini AI, Google OAuth | AS-IS |
| 9 | SSD 1: Registration & Login | Sequence | `sequence_registration.mmd` | `sequence_registration.puml` | Auth / User | User, SAYRAB System | AS-IS |
| 10 | SSD 2: Campaign Submission | Sequence | `sequence_campaign_submission.mmd` | `sequence_campaign_submission.puml` | Campaign | Fundraiser, SAYRAB System | AS-IS |
| 11 | SSD 3: Browse & Donate | Sequence | `sequence_donation.mmd` | `sequence_donation.puml` | Donation | Donor / Guest, SAYRAB System | AS-IS |
| 12 | SSD 4: Campaign Verification | Sequence | `sequence_campaign_verification.mmd` | `sequence_campaign_verification.puml` | Admin | Admin, SAYRAB System | AS-IS |
| 13 | SSD 5: Campaign Withdrawal | Sequence | `sequence_withdrawal.mmd` | `sequence_withdrawal.puml` | Finance | Fundraiser, Admin, SAYRAB System | AS-IS |
| 14 | SSD 6: Merchandise Shopping | Sequence | `sequence_merch_purchase.mmd` | `sequence_merch_purchase.puml` | Merch Store | Buyer/Donor, SAYRAB System | AS-IS |
| 15 | SSD 7: Manufacturer Production | Sequence | `sequence_manufacturer_workflow.mmd` | `sequence_manufacturer_workflow.puml` | Manufacturer | Admin, Manufacturer, Fundraiser, SAYRAB System | AS-IS |
| 16 | SSD 8: Revenue Distribution | Sequence | `sequence_revenue_distribution.mmd` | `sequence_revenue_distribution.puml` | Finance | Buyer, Admin, Manufacturer, Fundraiser, SAYRAB System | AS-IS |
| 17 | SSD 9: Cart & Saved Address | Sequence | `sequence_cart_address.mmd` | `sequence_cart_address.puml` | Merch Store | Buyer/Donor, LocalStorage, SAYRAB System | AS-IS |
| 18 | DFD Level 0: Context Diagram | DFD | `dfd_level_0.mmd` | `dfd_level_0.puml` | All Modules | Fundraiser, Donor, Admin, Manufacturer, Gemini AI | AS-IS |
| 19 | DFD Level 1: System Decomposition | DFD | `dfd_level_1.mmd` | `dfd_level_1.puml` | All Modules | Fundraiser, Donor, Admin, Manufacturer, Gemini AI | AS-IS |
| 37 | Unified DFD Level 2 (Complete System) | DFD | `dfd_level_2.mmd` | `dfd_level_2.puml` | All Modules | Fundraiser, Donor, Admin, Manufacturer, Gemini AI | AS-IS |
| 20 | DFD Level 2: Campaign Management | DFD | `dfd_level_2_campaign.mmd` | `dfd_level_2_campaign.puml` | Campaign | Fundraiser, Admin, Donor/Public | AS-IS |
| 21 | DFD Level 2: Donation Management | DFD | `dfd_level_2_donation.mmd` | `dfd_level_2_donation.puml` | Donation | Donor/Guest, Fundraiser | AS-IS |
| 22 | DFD Level 2: Merch & Orders | DFD | `dfd_level_2_merch_orders.mmd` | `dfd_level_2_merch_orders.puml` | Merch Store | Donor/Buyer, Admin | AS-IS |
| 23 | DFD Level 2: Manufacturing | DFD | `dfd_level_2_manufacturing.mmd` | `dfd_level_2_manufacturing.puml` | Manufacturer | Fundraiser, Admin, Manufacturer, Buyer, Gemini AI | AS-IS |
| 24 | DFD Level 2: Financial Mgmt | DFD | `dfd_level_2_finance.mmd` | `dfd_level_2_finance.puml` | Finance | Fundraiser, Admin, Manufacturer | AS-IS |
| 25 | System Class Diagram Overview | Class | `class_diagram.mmd` | `class_diagram.puml` | All Modules | All Models, Controllers, Services | AS-IS |
| 26 | Class Diagram: User Module | Class | `class_user_module.mmd` | `class_user_module.puml` | User / Auth | User, SavedAddress, Organization, AuthController | AS-IS |
| 27 | Class Diagram: Campaign Module | Class | `class_campaign_module.mmd` | `class_campaign_module.puml` | Campaign | Campaign, Donation, Referral, Review, Upload | AS-IS |
| 28 | Class Diagram: Merchandise Module | Class | `class_merchandise_module.mmd` | `class_merchandise_module.puml` | Merch Store | Store, Product, Design, Order, OrderItem | AS-IS |
| 29 | Class Diagram: Manufacturer Module | Class | `class_manufacturer_module.mmd` | `class_manufacturer_module.puml` | Manufacturer | Manufacturer, Quotation, Techpack, SampleProduction | AS-IS |
| 30 | Class Diagram: Admin & Finance | Class | `class_admin_finance_module.mmd` | `class_admin_finance_module.puml` | Admin & Finance | WithdrawalRequest, AdminNotification, PlatformSettings | AS-IS |
| 31 | High-Level Database ERD | ERD | `erd.mmd` | `erd.puml` | Database | Core 9 Mongoose Collections | AS-IS |
| 32 | ERD: Campaign & Donation | ERD | `erd_campaign_donation.mmd` | `erd_campaign_donation.puml` | Database | User, SavedAddress, Organization, Campaign, Donation, Referral, Review, Upload | AS-IS |
| 33 | ERD: Merchandise & Orders | ERD | `erd_merch_orders.mmd` | `erd_merch_orders.puml` | Database | Store, Product, Design, Order, OrderItem | AS-IS |
| 34 | ERD: Manufacturing & Quotations | ERD | `erd_manufacturing.mmd` | `erd_manufacturing.puml` | Database | Manufacturer, Quotation, QuotationMessage, Techpack, SampleProduction | AS-IS |
| 35 | ERD: Financial & Settings | ERD | `erd_financial.mmd` | `erd_financial.puml` | Database | WithdrawalRequest, PlatformSettings, PlatformStats, AdminNotification | AS-IS |

## Important Relationships & Business Rules Reflected

- **Direct Donations vs. Merchandise Orders:** Direct donations credit 100% of `Donation.amount` to `Campaign.amountRaised` (`donationController.js`) and never enter the manufacturer workflow. Merchandise orders compute `Order.revenueSplit` (`50% organization`, `45% manufacturer`, `5% sayrab`) via `utils/revenueSplit.js` and credit 50% to `Campaign.amountRaised` (`orderController.js`).
- **AS-IS Campaign Visibility & Withdrawal Gating:** Implemented in `campaignController.js` and `withdrawalController.js`:
  - `draft` campaigns are hidden from public listing (`status: { $nin: ['draft', 'suspended', 'terminated', 'cancelled'] }`).
  - `pending_verification` and `under_review` campaigns with `status: 'active'` are publicly visible and accept donations.
  - Withdrawals require **both** `verificationStatus` in `['verified', 'emergency_verified']` **and** campaign completion (`goal_achieved`, `expired`, `completed`, `amountRaised >= fundingGoal`, or `endDate < now`).
