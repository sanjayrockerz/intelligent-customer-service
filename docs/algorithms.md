# Algorithms and policy

## Classification

The rule engine normalizes case, whitespace and punctuation then counts explicit category phrase matches. Multiword phrases carry a slightly higher signal weight. The winning category is selected by score with a stable alphabetical tie-break; no signal falls back to `general`. Rule confidence is a bounded display score derived from the winning score and margin, not a probability. The UI labels it “rule confidence.”

## Priority

Priority combines broad service impact (+5), time-sensitive language (+2), high-risk customer impact (+2), and billing/account risk (+1). Scores map to P1 at 6+, P2 at 4+, P3 at 2+, otherwise P4. Thus an urgent duplicate payment is P2, while an urgent system-wide checkout outage reaches P1. SLA defaults are P1 15m/4h, P2 60m/8h, P3 4h/24h, P4 24h/72h (response/resolution).

## Routing

Postgres filters to available agents with an exact category skill, locks candidates, calculates active assigned tickets/capacity and chooses the lowest utilization. Deterministic ordering breaks ties. No eligible capacity leaves the ticket unassigned. The transaction lock is the authority; browser state is not. Revisit lock contention with load tests before scaling high write volume.

## Queue structure

Persistent queue ordering uses indexed Postgres fields and paginated queries. A typed in-memory binary heap was not added because no bounded fetched queue consumer currently needs it. If a future worker uses one, order by priority, SLA deadline, then creation timestamp; insert and remove top are O(log n), peek is O(1). It must never replace database ordering across Vercel instances.

## Analytics

First response is first public agent reply minus ticket creation. Resolution is resolution timestamp minus ticket creation. SLA compliance is on-time resolved tickets divided by resolved tickets with a resolution deadline. Internal notes do not count as responses. Customer satisfaction is not measured because there is no feedback data.

## Phase 3 local routing and forecasting

The local multichannel router filters agents by active availability and exact category skill, then sorts by active tickets/capacity and stable agent ID. For A configured agents this is O(A log A); the demo roster is intentionally small. The hosted Phase 1 RPC continues to lock and count candidates transactionally and is the authority after tenant cutover. Daily forecasting zero-fills dates and uses either a 7-day moving average or the mean for matching weekdays from up to four prior weeks. Holdout evaluation is chronological; each prediction uses only dates before the held-out date.
