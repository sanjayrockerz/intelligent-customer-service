export type ForecastPoint = { date: string; actual: number | null; predicted: number | null };
export type ForecastResult = { method: "moving-average-7d" | "day-of-week-baseline"; horizonDays: 7 | 14; generatedAt: string; historyDays: number; timezone: string; points: ForecastPoint[]; evaluation: { mae: number; baselineMae: number; holdoutDays: number } | null; note: string };

export function buildForecast(timestamps: string[], options: { horizonDays: 7 | 14; timezone?: string; now?: Date }): ForecastResult {
  const timezone = options.timezone ?? "UTC";
  const now = options.now ?? new Date();
  const dateKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  const counts = new Map<string, number>();
  for (const timestamp of timestamps) { const key = dateKey(new Date(timestamp)); counts.set(key, (counts.get(key) ?? 0) + 1); }
  const today = new Date(`${dateKey(now)}T12:00:00Z`);
  const days: { date: string; count: number }[] = [];
  for (let offset = 55; offset >= 0; offset--) { const d = new Date(today); d.setUTCDate(d.getUTCDate() - offset); const key = dateKey(d); days.push({ date: key, count: counts.get(key) ?? 0 }); }
  const observedDays = [...counts.keys()].sort();
  const historyDays = observedDays.length ? Math.min(56, Math.floor((Date.parse(`${observedDays.at(-1)}T00:00:00Z`) - Date.parse(`${observedDays[0]}T00:00:00Z`)) / 86_400_000) + 1) : 0;
  if (historyDays < 14) return { method: "moving-average-7d", horizonDays: options.horizonDays, generatedAt: now.toISOString(), historyDays, timezone, points: days.map((d) => ({ date: d.date, actual: d.count, predicted: null })), evaluation: null, note: "Insufficient history for forecast. At least 14 days of historical coverage are required." };
  const method = historyDays >= 28 ? "day-of-week-baseline" : "moving-average-7d";
  const predictions: number[] = [];
  for (let i = 0; i < options.horizonDays; i++) {
    const targetWeekday = new Date(`${days.at(-1)!.date}T12:00:00Z`); targetWeekday.setUTCDate(targetWeekday.getUTCDate() + i + 1);
    const sample = method === "day-of-week-baseline" ? days.slice(0, -7).filter((d) => new Date(`${d.date}T12:00:00Z`).getUTCDay() === targetWeekday.getUTCDay()).slice(-4) : days.slice(-7);
    predictions.push(Math.max(0, sample.reduce((sum, d) => sum + d.count, 0) / Math.max(1, sample.length)));
  }
  const holdoutStart = days.length - 8; const holdout = days.slice(holdoutStart, holdoutStart + 7);
  const errors = holdout.map((actual, offset) => {
    const end = holdoutStart + offset; const training = days.slice(0, end);
    const predicted = method === "day-of-week-baseline" ? training.filter((item) => new Date(`${item.date}T12:00:00Z`).getUTCDay() === new Date(`${actual.date}T12:00:00Z`).getUTCDay()).slice(-4).reduce((sum, item, _, sample) => sum + item.count / sample.length, 0) : training.slice(-7).reduce((sum, item, _, sample) => sum + item.count / sample.length, 0);
    const previousWeek = days[end - 7]?.count ?? 0;
    return { error: Math.abs(actual.count - predicted), baselineError: Math.abs(actual.count - previousWeek) };
  });
  const mae = errors.reduce((sum, item) => sum + item.error, 0) / errors.length;
  const baselineMae = errors.reduce((sum, item) => sum + item.baselineError, 0) / errors.length;
  const future = predictions.map((predicted, i) => { const date = new Date(`${days.at(-1)!.date}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + i + 1); return { date: dateKey(date), actual: null, predicted: Math.round(predicted * 10) / 10 }; });
  return { method, horizonDays: options.horizonDays, generatedAt: now.toISOString(), historyDays, timezone, points: [...days.map((d) => ({ date: d.date, actual: d.count, predicted: null })), ...future], evaluation: { mae: Math.round(mae * 100) / 100, baselineMae: Math.round(baselineMae * 100) / 100, holdoutDays: holdout.length }, note: "Forecast and chronological holdout use synthetic demo tickets until connected to persisted organization history." };
}
