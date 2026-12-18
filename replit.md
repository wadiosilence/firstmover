# First Mover - Prediction Market Tracker

## Overview

First Mover is a real-time dashboard application for tracking betting activity from new accounts on prediction markets like Polymarket and Kalshi. The application helps users identify trends and make smarter predictions by monitoring new user activity, bet patterns, and market movements.

The system follows a data-focused dashboard design inspired by Linear, Robinhood, and TradingView, emphasizing information density, financial clarity, and real-time updates.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter for lightweight client-side routing
- **State Management**: TanStack React Query for server state and caching
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with CSS variables for theming (light/dark mode support)
- **Build Tool**: Vite for development and production builds

The frontend follows a page-based structure with shared components:
- Pages: Dashboard, Bets, Markets, Users, Alerts, Settings
- Reusable components: BetCard, MarketCard, UserCard, StatCard, FilterPanel
- UI primitives in `client/src/components/ui/` (shadcn components)

### Backend Architecture
- **Runtime**: Node.js with Express
- **Language**: TypeScript (ESM modules)
- **API Pattern**: RESTful JSON APIs under `/api/*` prefix
- **Development**: Vite dev server with HMR integration via custom middleware

### Data Layer
- **ORM**: Drizzle ORM for type-safe database operations
- **Schema Validation**: Zod with drizzle-zod for runtime validation
- **Database**: PostgreSQL (configured via DATABASE_URL environment variable)
- **Current Storage**: In-memory storage implementation with seeded demo data (MemStorage class)

### Data Models
- **Markets**: Prediction market questions with prices, volume, status
- **Bets**: Individual trades with user, market, amount, side (YES/NO), accountAgeDays/accountAgeHours, isFirstBet, clusterId
- **TrackedUsers**: New accounts being monitored with stats (totalBets, totalVolume, openPositions), accountAgeDays/accountAgeHours, follow status, first bet info, clusterId
- **Users**: Application users (authenticated via Replit Auth)
- **Alerts**: User-defined alert rules with compound conditions
- **AlertConditions**: Individual conditions for alerts (platform, category, accountAgeHours, betAmount)
- **AlertNotifications**: Triggered alert instances linked to matching bets
- **WalletClusters**: Groups of linked wallets with confidence scores and behavioral signals
- **MarketOutcomes**: Resolution data for markets (winning outcome, resolution timestamp, source)

### Key Features
- **Fresh Accounts Filter (0-48h)**: Filter users and bets by accounts less than 48 hours old
- **Alerts System**: Create custom alerts with compound conditions (e.g., fresh whale: accounts ≤48h old + bets ≥$10K)
- **Open Positions**: Track number of open positions per user (replaced misleading win rate metric)
- **Follow System**: Follow users to track their betting activity
- **First Bet Tracking**: Track and display first bets with "First Bet" badge, dedicated tab in Bet Feed
- **Wallet Clustering**: Identify linked accounts via behavioral patterns (shared markets, similar timing, similar amounts)

### Invite-Only Beta Access
- **Allowlist System**: Only users with email in allowlist can sign up during beta
- **Access Flow**:
  1. Admin adds email to allowlist via Admin Panel > Beta Access List
  2. User attempts to sign in with Replit Auth
  3. Auth callback checks if email is in allowlist (or user already exists)
  4. If found and not revoked, user can proceed; status updated to "accepted"
  5. Users not in allowlist see "ACCESS_DENIED" error
- **Admin Email Auto-Access**: 
  - `ADMIN_EMAILS` environment variable (comma-separated list of emails)
  - Admin emails bypass allowlist check entirely
  - Admin role auto-granted on login if email matches
  - Works in both development and production environments
- **Allowlist Statuses**: pending (invited, not yet signed in), accepted (signed in), revoked (access removed)
- **Admin Management**:
  - GET /api/admin/allowlist - List all allowlist entries
  - POST /api/admin/allowlist - Add email to allowlist
  - PATCH /api/admin/allowlist/:id - Update status (revoke/reinstate)
  - DELETE /api/admin/allowlist/:id - Remove entry entirely
- **Database Table**: `allowlist` with email, status, notes, invitedBy, acceptedAt

### Subscription & Payment System
- **Subscription Tiers**: Free and Pro ($29/mo) tiers with feature gating
- **Feature Gating**: Soft-gating approach that shows users what they're missing with upgrade prompts
- **Gated Features (Pro)**:
  - Fresh Accounts Filter (0-48h)
  - CSV Export
  - Wallet Cluster Visualization
  - Alert Backtesting
  - Email Notifications
  - API Access
  - Up to 50 alerts (vs 3 for free)
- **Payment Backend**: Stripe integration via Replit Connection API (stripe-replit-sync)
- **Portability**: Stripe client supports dual-mode credentials:
  - On Replit: Uses secure connection API (automatic credential management)
  - Self-hosted: Falls back to `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY` env vars
  - Note: When self-hosted, replace stripe-replit-sync with standard Stripe webhook handling
- **Stripe Architecture**:
  - `server/stripeClient.ts` - Dual-mode credentials (Replit API or env vars)
  - `server/webhookHandlers.ts` - Processes Stripe webhooks with business logic
  - `server/services/payment.ts` - Payment operations (checkout, cancel, reactivate)
  - `scripts/seed-stripe-products.ts` - Creates Pro subscription product in Stripe
- **Environment Variables**:
  - `STRIPE_PRO_MONTHLY_PRICE_ID` - Monthly price ID from Stripe
  - `STRIPE_PRO_YEARLY_PRICE_ID` - Yearly price ID from Stripe
- **Stripe Data Sync**: stripe-replit-sync creates `stripe` schema tables and syncs products/prices/subscriptions
- **Payment Routes**:
  - GET /api/subscription - Current subscription info
  - GET /api/subscription/plans - Available plans
  - GET /api/subscription/status - Check if Stripe is configured
  - POST /api/subscription/checkout - Create Stripe checkout session
  - POST /api/subscription/cancel - Cancel subscription
  - POST /api/subscription/reactivate - Reactivate subscription
  - POST /api/webhooks/stripe - Stripe webhook handler

### Security Implementation
- **Security Headers**: Helmet.js with CSP, X-Frame-Options, X-Content-Type-Options, HSTS
- **Rate Limiting**: 
  - Global: 100 requests per 15 minutes per IP
  - Auth endpoints: 10 requests per 15 minutes per IP  
  - API: 60 requests per minute
- **CSRF Protection**: SameSite=Lax cookies with HttpOnly and Secure flags
- **Authentication**: All sensitive data endpoints require authentication
- **SQL Injection Prevention**: Drizzle ORM with parameterized queries
- **Dependencies**: npm audit clean (0 vulnerabilities)

### Admin Panel
- **Access**: Admin-only section accessible at /admin (visible in sidebar only for admin users)
- **User Management**: View all users, search/filter, gift Pro access to beta testers
- **Gift System**: Grant Pro access for 30/90/365 days or unlimited duration with notes
- **Role Management**: Change user roles between 'user' and 'admin'
- **Metrics Dashboard**: Total users, Pro subscribers, total volume, active alerts
- **Audit Logging**: Track admin actions (gift granted/revoked, role changes)
- **Admin Routes**:
  - GET /api/admin/check - Check if current user is admin
  - GET /api/admin/users - List all users with pagination
  - GET /api/admin/metrics - Dashboard metrics
  - GET /api/admin/audit-logs - Admin action audit trail
  - POST /api/admin/users/:id/gift - Grant Pro access
  - POST /api/admin/users/:id/revoke-gift - Revoke gifted Pro
  - PATCH /api/admin/users/:id/role - Update user role

### Email Notification System
- **Email Provider**: Resend API (manual setup via RESEND_API_KEY secret)
- **FROM Address**: "First Mover <alerts@firstmover.co>" (requires domain verification in Resend)
- **Email Types**:
  - Alert notifications (triggered when user alerts match new bets)
  - Beta welcome emails (sent when users join)
  - Weekly performance digest (scheduled digest emails)
- **Templates Location**: `server/emails/` using React Email
  - `alert-notification.tsx` - Dark theme alert emails
  - `beta-welcome.tsx` - Onboarding emails
  - `performance-digest.tsx` - Weekly summary
- **Email Service**: `server/services/email.ts` - Handles sending with logging
- **User Preferences**: Stored in users table (emailAlertsEnabled, weeklyDigestEnabled)
- **Pro Feature**: Email notifications gated to Pro subscribers only
- **Routes**:
  - GET /api/user/preferences - Get notification preferences
  - PATCH /api/user/preferences - Update notification preferences
- **Database Table**: `email_logs` tracks all sent emails with status and Resend message IDs

### Real-Time Data Integration
- **Polymarket API Client** (`server/services/polymarketClient.ts`):
  - Gamma API (no auth): Market metadata, events - ✅ Working
  - CLOB API: Prices, order books, trades (auth required for trades)
  - Data API (auth required): User positions, activity
- **Kalshi API Client** (`server/services/kalshiClient.ts`):
  - REST API at `api.elections.kalshi.com` (moved from trading-api.kalshi.com)
  - Markets, events, trades - ✅ Working (public endpoints)
  - Positions require authentication
- **HTTP Client** (`server/services/httpClient.ts`):
  - Shared HTTP wrapper with retry logic, exponential backoff
  - Rate limiting (50 requests/minute self-imposed)
  - 429 error handling with Retry-After header support
- **Data Ingestion Job** (`server/jobs/dataIngestionJob.ts`):
  - Started automatically on server boot (`server/index.ts`)
  - Market sync: Every 15 minutes (100 Polymarket + 100 Kalshi)
  - Activity sync: Every 2 minutes (Kalshi trades working, Polymarket requires API key)
  - Tracks new accounts (1-28 days old)
  - Creates bets and tracked users from API activity
- **Environment Variables**:
  - `USE_DEMO_DATA=true` to enable demo data (default: empty storage for beta)
  - `KALSHI_API_KEY_ID` and `KALSHI_PRIVATE_KEY` for authenticated Kalshi endpoints
- **Current Status**:
  - ✅ Polymarket markets syncing (Gamma API)
  - ✅ Kalshi markets syncing (elections API)
  - ✅ Kalshi trades syncing (public trades endpoint)
  - ⚠️ Polymarket trades require CLOB API key (not currently configured)
- **Beta Limitations**:
  - Account age is "first seen" timestamp (not actual account creation date)
  - Kalshi trades are stored anonymously (public API doesn't expose user identity)
  - Sync state is in-memory only; will reset on server restart
  - For production: implement persistent api_sync_state and cursor-based incremental fetching

### Remaining TODO
- **Referral Code System**: Affiliate monetization with unique codes
- **API Access**: Build public API endpoints for Pro users

### Key Design Patterns
- Shared schema between frontend and backend (`shared/schema.ts`)
- Path aliases: `@/` for client source, `@shared/` for shared code
- Type-safe API responses matching Drizzle schema types
- Filter-based data fetching with query string parameters

### Code Documentation Standards
The codebase follows comprehensive JSDoc documentation standards:
- **File Headers**: Every major file includes `@file` and `@description` tags documenting purpose and capabilities
- **Function Documentation**: Functions include `@param` and `@returns` tags with type information
- **Inline Comments**: External function calls (Stripe API, storage methods, auth functions) are annotated with explanatory comments
- **Key Documented Files**:
  - `shared/schema.ts` - Database schema with field-level documentation
  - `shared/models/auth.ts` - User types and feature access definitions
  - `shared/models/subscription.ts` - Payment and subscription types
  - `server/services/payment.ts` - Stripe integration with webhook handling
  - `server/replit_integrations/auth/` - Complete auth integration documentation
  - `client/src/hooks/` - All hooks with usage examples
  - `client/src/pages/` - Page components with feature descriptions

## External Dependencies

### Database
- PostgreSQL database (required, configured via `DATABASE_URL`)
- Drizzle Kit for schema migrations (`npm run db:push`)

### UI/Component Libraries
- Radix UI primitives (dialog, dropdown, tabs, etc.)
- Lucide React for icons
- Recharts for data visualization
- Embla Carousel for carousels
- date-fns for date formatting

### Development Tools
- Vite with React plugin
- Replit-specific plugins for error overlay and dev tools
- esbuild for production server bundling

### Fonts
- Inter (primary UI font)
- JetBrains Mono (monospace for numbers/metrics)
- DM Sans, Fira Code, Geist Mono (additional font options)
## My Trades (read-only Kalshi account sync)

- Page: `/my-trades`. Sync: `server/services/kalshiSync.ts` (`syncMyTrades()`), runs at 8am, noon, 6pm and 11pm ET (`server/myTrades/schedule.ts`) and from the "Sync now" button. Shell: `npm run trades:sync` (add `-- fills` for fills only, `-- --full` to re-pull everything).
- Only GET calls to `/portfolio/fills`, `/portfolio/positions`, `/portfolio/settlements`, `/portfolio/balance` (`server/services/kalshiPortfolioClient.ts`). No order/cancel/amend/transfer code.
- Secrets: `KALSHI_API_KEY_ID`, `KALSHI_PRIVATE_KEY` (PEM). Optional sheet export: `SHEETS_EXPORT=on`, `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON` (appends to the "Fills" tab only).
- After pulling, run `npm run db:push:kalshi` once. It creates only the `kalshi_*` / `market_edge_*` tables and leaves older, drifted tables alone (plain `db:push` would prompt to rename legacy columns).
- Tests: `npm test` runs vitest through npx; Replit's package firewall blocks vitest's tinypool dependency, so it is not a devDependency and tests don't run inside Replit.
