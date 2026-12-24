# Ticket volume forecasting

`src/lib/forecasting/forecast.ts` builds daily counts for an explicitly supplied organization history and timezone. It includes zero-ticket days. With at least 28 ticket records it uses a same-day-of-week baseline from up to four historical weeks; with 14 to 27 it uses a recent 7-day moving average; below 14 it reports insufficient history. Predictions are clamped nonnegative and no confidence percentage is shown.

Evaluation uses the most recent chronological 7-day holdout and compares the selected forecast method with a prior-week same-day baseline using mean absolute error. It does not train on dates later than the evaluated date. The local page labels all seeded history as synthetic. The current data model/API provides organization and horizon only; category/channel filters and persisted forecast snapshots await the tenant persistence adapter.

The demo seeded ticket series is illustrative and does not measure customer demand. Forecast accuracy must not be represented as operational performance.
