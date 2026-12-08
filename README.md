# Sayrab - Fundraising & Merchandise Platform

A MERN stack platform for verified fundraising campaigns, donations, referral sharing, and branded merchandise.

## Tech Stack

- **MongoDB** - Database
- **Express.js** - REST API
- **React (Vite)** - Frontend
- **Node.js** - Runtime

## Features

- Public website with navigation: Home, Start a Campaign, Merchandise Store, Reviews, About Us, Login/Sign Up
- Featured campaigns carousel, search, filters, categories, active campaign grid, and emergency campaigns section
- Campaign cards with funding progress, timeline, donors, shares, and verification status
- Campaign detail page with story, progress, donation, share links, referral links, and leaderboard
- Donor/fundraiser auth today, with target customer/manager roles documented in the roadmap
- Temporary demo auth while MongoDB is not attached
- Campaign creation with verification workflow
- Donation system with simulated payment methods ready for gateway integration
- Referral/affiliate tracking for logged-in users
- Merchandise store with categories, search, and cart-ready UI
- Brand product workspace with a 50-style garment catalog, saved tech-pack drafts, imported example specifications, and a reference-image library
- Procurement workspace backed by Sayrab's existing quotation, account, upload, and order APIs
- Manager dashboard route at `/dashboard`
- Reviews page and About Us page

## Roadmap

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the planned customer app, campaign manager dashboard, backend APIs, database collections, AI design flow, Stripe payment flow, analytics, payouts, admin module, and manufacturing module.

The signed-in LabwearOS catalog and its two example tech packs are bundled under `frontend/public/labwearos/`. Imported account examples are labeled as references and are not Sayrab orders or live quotations. The capture scope and account state are recorded in `frontend/src/data/labwearos-import.json` and `frontend/public/labwearos/IMPORT-NOTES.txt`.

For cloud delivery, run the catalog inventory and use the import and verification workflow in [Cloudinary and MongoDB catalog deployment](docs/cloudinary-catalog-deployment.md).

### Capturing the LabwearOS library

The current workspace includes 61 captured fabric entries, 36 trims, 139 construction options, two packaging options, and the source category index. The product builder shows source IDs, family groups, explicit source-label usage, and matches found in the two captured example tech packs. It leaves compatibility unassigned where the source did not state a relationship.

To refresh the catalog from a signed-in LabwearOS account, install the Playwright browser once and run the read-only exporter:

```bash
npm run labwearos:install-browser
npm run labwearos:export
```

The opened browser uses a separate local profile; sign in there if needed. The exporter writes the full capture to `frontend/src/data/labwearos-full-library.json` and refreshes the catalog data consumed by the workspace. Add `-- --download-images` to save visible source images under `frontend/public/labwearos/library/`; signed image links can expire, so run that option while the library is signed in and available.

## Extensible Modules

- **Admin** - `/api/admin/*` placeholder route exists for verification, emergency campaigns, and moderation
- **Payments** - Wire real payment gateways into the payment/order flow
- **Merchandise Checkout** - Complete order model, checkout, and tracking
- **AI Design Studio** - Add design generation and approval APIs
- **Analytics** - Add campaign traffic, conversion, revenue, and product performance reporting
- **File Uploads** - Identity docs and campaign evidence via multer

## Prerequisites

- Node.js 18+
- MongoDB running locally or a MongoDB Atlas URI

## Setup

```bash
# Install all dependencies
npm run install:all

# Copy environment file
cp backend/.env.example backend/.env

# Add your MongoDB Atlas URI, JWT secret, and Google OAuth credentials in backend/.env

# Seed demo data when MongoDB is connected
npm run seed

# Run backend and frontend concurrently
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:5000

## MongoDB and Google Auth

The backend reads MongoDB and Google OAuth settings from `backend/.env`.

```env
MONGODB_URI=mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/sayrab
JWT_SECRET=replace_with_a_long_random_secret
CLIENT_URL=http://localhost:5173
API_URL=http://localhost:5000
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:5000/api/auth/google/callback
```

In Google Cloud Console, add this authorized redirect URI:

```text
http://localhost:5000/api/auth/google/callback
```

## Demo Accounts After Seed

| Role       | Email             | Password    |
|------------|-------------------|-------------|
| Fundraiser | ahmed@example.com | password123 |
| Donor      | sara@example.com  | password123 |

## Temporary Demo Login Without MongoDB

Until MongoDB is attached, the backend starts in demo mode and lets you log in with:

| Role | Email             | Password    |
|------|-------------------|-------------|
| Demo | demo@sayrab.local | password123 |

Sign up also works in demo mode, but those accounts are temporary and are not saved after refresh or server restart.

## Current Project Structure

```text
SayarbNewV4/
+-- backend/
|   +-- config/         # Database connection
|   +-- constants/      # Categories, statuses, roles
|   +-- controllers/    # Route handlers
|   +-- middleware/     # Auth and role guards
|   +-- models/         # Mongoose schemas
|   +-- routes/         # API routes
|   +-- seed/           # Demo data
|   +-- utils/          # Token and demo helpers
|   +-- server.js
+-- docs/
|   +-- ARCHITECTURE.md # Product architecture and phased roadmap
+-- frontend/
|   +-- public/         # sayrab.png logo
|   +-- src/
|       +-- api/        # Axios client
|       +-- components/ # UI components
|       +-- context/    # Auth context
|       +-- pages/      # Route pages
+-- sayrab.png
```

## Target Project Structure

The long-term split can become:

```text
sayrab/
+-- frontend/
|   +-- customer/
|   +-- manager-dashboard/
+-- backend/
    +-- models/
    +-- routes/
    +-- controllers/
    +-- middleware/
    +-- services/
```

For the MVP, keeping the current `frontend/` and `backend/` split is simpler.

## API Overview

| Endpoint | Description |
|----------|-------------|
| `GET /api/campaigns` | List active campaigns with search, filter, sort, and pagination |
| `GET /api/campaigns/featured` | Featured carousel campaigns |
| `GET /api/campaigns/emergency` | Admin-managed emergency campaigns |
| `GET /api/campaigns/:slug` | Campaign details |
| `POST /api/campaigns` | Create campaign as fundraiser/manager |
| `POST /api/donations` | Make a donation as guest or registered user |
| `GET /api/referrals/link/:campaignId` | Get referral/share link |
| `GET /api/products` | Merchandise catalog |
| `GET /api/reviews` | Published reviews |
| `GET /api/platform/about` | About page content and stats |
