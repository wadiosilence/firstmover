# Parts bin

Features parked in December 2026 when FirstMover became a personal Kalshi
tool (Market Edge). Nothing here was deleted: each item is switched off or
hidden and can be brought back.

| What | How it's parked | How to bring it back |
| --- | --- | --- |
| New-account tracker pages: Dashboard, Bet Feed, Markets, New Users, Clusters, Alerts | Hidden from the sidebar (`parkedNavItems` in `client/src/components/app-sidebar.tsx`). Routes still work (Dashboard moved to `/dashboard`). | Move items back into `mainNavItems`. |
| Polymarket sync + 2-minute Kalshi trade sync (`server/jobs/dataIngestionJob.ts`) | Not started | `ENABLE_LEGACY_INGESTION=1` |
| Alert engine + alert emails (`server/alertEngine.ts`, `server/emails/`) | Not wired to anything (it wasn't called before either); depends on the ingestion job | Wire `evaluateAlertsForBet` into ingestion |
| Stripe / Pro gating / upgrade page | Stripe init skipped; upgrade page not linked | `ENABLE_STRIPE=1` |
| Landing + early-access pages | Signed-out visitors go to `/login`; `/early-access` redirects | Swap `<Login />` back to `<Landing />` in `client/src/App.tsx` |
| Kalshi login/portfolio methods | Moved to `kalshiClient-auth-methods.ts.txt` (not compiled). FirstMover is read-only on Kalshi. | Don't, unless you want trading/account access |

The sign-in allowlist is **still on**: it's what keeps other Replit users out
of a personal app.
