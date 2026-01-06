# MarketPulse - Prediction Market Tracker

## Overview

MarketPulse is a real-time dashboard application for tracking betting activity from new accounts on prediction markets like Polymarket and Kalshi. The application helps users identify trends and make smarter predictions by monitoring new user activity, bet patterns, and market movements.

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
- **Bets**: Individual trades with user, market, amount, side (YES/NO)
- **TrackedUsers**: New accounts being monitored with stats and follow status
- **Users**: Application users (for future authentication)

### Key Design Patterns
- Shared schema between frontend and backend (`shared/schema.ts`)
- Path aliases: `@/` for client source, `@shared/` for shared code
- Type-safe API responses matching Drizzle schema types
- Filter-based data fetching with query string parameters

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