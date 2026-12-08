# SAYRAB Diagram-to-Report Index

This index maps every generated diagram in `docs/sayrab-diagrams/` to its corresponding chapter in the SAYRAB Final Year Project LaTeX report (`main.tex` / Overleaf) and target PDF export filename.

| Report Chapter | Target LaTeX Export Filename | Source Diagram(s) | Purpose in Report |
|---|---|---|---|
| **Chapter 2: Overall Description** | `system_flow.pdf` | `system_flow.mmd` / `.puml` | High-level interaction across Public Web, User, Admin, and Manufacturer modules |
| **Chapter 7: System Architecture** | `system_architecture.pdf` | `system_architecture.mmd` / `.puml` | 3-Tier MERN architecture (React 19 SPA, Express 4.21 REST API, Mongoose/MongoDB, Gemini AI) |
| **Chapter 5: Detailed Module Description** | `activity_diagram.pdf` | `activity_diagram.mmd` / `.puml` | Master cross-role operational workflow |
| **Chapter 5 / 6: Campaign Lifecycle** | `activity_campaign.pdf` | `activity_campaign.mmd` / `.puml` | Draft vs. pending-verification submission and admin approval |
| **Chapter 5 / 9: Donations & Withdrawals** | `activity_donation_withdrawal.pdf` | `activity_donation_withdrawal.mmd` / `.puml` | Direct donation rules and dual-gated withdrawal eligibility |
| **Chapter 5: Merchandise E-Commerce** | `activity_merch_purchase.pdf` | `activity_merch_purchase.mmd` / `.puml` | Store browsing, cart sync, saved addresses, and 50/45/5 checkout |
| **Chapter 5: Manufacturer Operations** | `activity_manufacturer_workflow.pdf` | `activity_manufacturer_workflow.mmd` / `.puml` | Techpacks, quotations, sample/bulk production, and shipping |
| **Chapter 6: Use Case Specification** | `use_case_diagram.pdf` | `use_case_diagram.mmd` / `.puml` | Complete system boundary, actors, and grouped use cases |
| **Chapter 6: SSDs (Auth)** | `sequence_registration.pdf` | `sequence_registration.mmd` / `.puml` | Registration and JWT login black-box sequence |
| **Chapter 6: SSDs (Campaign)** | `sequence_campaign.pdf` | `sequence_campaign_submission.mmd` / `.puml`, `sequence_campaign_verification.mmd` / `.puml` | Campaign creation/submission and admin verification |
| **Chapter 6: SSDs (Donation & Withdrawal)** | `sequence_donation.pdf` | `sequence_donation.mmd` / `.puml`, `sequence_withdrawal.mmd` / `.puml` | Public donation flow and dual-gated withdrawal payout |
| **Chapter 6: SSDs (Merchandise & Cart)** | `sequence_merch_purchase.pdf` | `sequence_merch_purchase.mmd` / `.puml`, `sequence_cart_address.mmd` / `.puml` | Checkout, saved delivery address retrieval, and cart updates |
| **Chapter 6: SSDs (Manufacturing & Split)** | `sequence_manufacturing.pdf` | `sequence_manufacturer_workflow.mmd` / `.puml`, `sequence_revenue_distribution.mmd` / `.puml` | Production lifecycle and 50/45/5 revenue allocation |
| **Chapter 7: System Design (DFD 0)** | `dfd_level_0.pdf` | `dfd_level_0.mmd` / `.puml` | Context diagram with external entities |
| **Chapter 7: System Design (DFD 1)** | `dfd_level_1.pdf` | `dfd_level_1.mmd` / `.puml` | 9-process logical decomposition with 10 data stores |
| **Chapter 7: System Design (DFD 2)** | `dfd_level_2.pdf` | `dfd_level_2.mmd` / `.puml` (Unified) + per-subsystem decompositions | Complete unified Level 2 decomposition of all connected SAYRAB subsystems |
| **Chapter 7: Conceptual & Class Design** | `domain_model.pdf` | `domain_model.mmd` / `.puml` | Conceptual business entities and relationships |
| **Chapter 7: UML Class Architecture** | `class_diagram.pdf` | `class_diagram.mmd` / `.puml` (Unified) + 5 module diagrams | Unified system UML Class Diagram with all models, controllers, and services |
| **Chapter 8: Database Design** | `erd.pdf` | `erd.mmd` / `.puml` (Unified) + 4 domain ERDs | Complete unified ERD covering all 20 MongoDB collections and embedded schemas |
