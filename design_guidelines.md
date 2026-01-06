# Design Guidelines: Prediction Market Tracker

## Design Approach: Data-Focused Dashboard System
**Primary Inspiration:** Linear + Robinhood + TradingView  
**Rationale:** Clean data presentation, financial clarity, real-time information density

## Core Design Principles
1. **Information Hierarchy First:** Data scanability over decoration
2. **Density with Breathing Room:** Pack information efficiently without overwhelming
3. **Real-time Clarity:** Status indicators, live updates, clear metrics
4. **Action-Oriented:** Quick filtering, sorting, and bet tracking

## Typography
- **Primary Font:** Inter (via Google Fonts)
- **Monospace Numbers:** JetBrains Mono for betting amounts, odds, percentages
- **Hierarchy:**
  - Page Titles: text-2xl font-semibold
  - Section Headers: text-lg font-medium
  - Data Labels: text-sm font-medium uppercase tracking-wide
  - Metrics/Numbers: text-xl md:text-3xl font-bold (monospace)
  - Body Text: text-base
  - Timestamps/Meta: text-xs text-gray-500

## Layout System
**Spacing Primitives:** Tailwind units of 2, 4, 6, 8, 12, 16
- Card padding: p-6
- Section gaps: gap-4 to gap-8
- Page margins: px-4 md:px-8

## Component Library

### Dashboard Structure
- **Sidebar Navigation (left):** Fixed, 240px width, user profile at top, main nav items, market filters
- **Main Content Area:** Dynamic width, scrollable, dense data grids
- **Top Bar:** Search, time filters, refresh indicator, notifications

### Data Cards
- **Bet Card:** User avatar, username (with account age badge), market name, position, amount, timestamp, current status
- **User Profile Card:** Avatar, stats grid (total bets, win rate, total volume, account age), recent activity
- **Market Summary Card:** Market question, total volume, number of bets tracked, price movement indicator

### Data Displays
- **Tables:** Striped rows, sortable columns, sticky headers, compact row height
- **Metrics Grid:** 2-4 column responsive grid showing key stats
- **Activity Feed:** Timeline-style list with status indicators
- **Charts:** Line charts for price movement, bar charts for volume (using Chart.js)

### Interactive Elements
- **Filters Panel:** Multi-select dropdowns for user age, bet size, markets
- **Sort Controls:** Icon buttons with active state indicators
- **Refresh Button:** With loading spinner state
- **Action Buttons:** Primary (Track/Follow), Secondary (View Details)

### Status Indicators
- **Account Age Badges:** Pill-shaped, small, subtle (1-7 days, 8-14 days, 15-28 days)
- **Bet Status:** Green up/red down arrows for winning/losing positions
- **Live Indicator:** Pulsing dot for real-time updates

## Hero/Header Section
**No traditional hero.** Dashboard leads with:
- Prominent stats overview (4-column grid): Total tracked users, Total bets today, Highest volume bet, Win rate trend
- Quick filter bar immediately below
- Main data table/feed starts immediately after

## Navigation
- **Sidebar sections:** Dashboard, New Users, Top Bets, Markets, Alerts, Settings
- **Secondary nav:** Tabs within main content (All Bets, Winning Positions, Large Bets)

## Images
**Minimal imagery approach:**
- User avatars (circular, 32px-40px)
- Market category icons (small, 16px-20px)
- No hero image
- No decorative backgrounds

## Data Visualization
- **Price Charts:** Compact sparklines in tables, expandable full charts
- **Volume Bars:** Horizontal bars for bet size comparison
- **Trend Indicators:** Arrow icons with percentage changes

## Animations
**Minimal, purposeful only:**
- Smooth data updates (fade-in for new bets)
- Loading skeletons for data fetching
- Hover states on interactive elements
- NO scroll animations, NO page transitions

## Responsive Behavior
- Desktop (1024px+): Full sidebar + multi-column data grids
- Tablet (768px): Collapsible sidebar + 2-column grids
- Mobile (<768px): Bottom nav bar + single column stacked cards