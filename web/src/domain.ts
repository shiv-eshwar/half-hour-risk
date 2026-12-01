export const models = [
  "tape_logistic_0.01",
  "bars_logistic_0.01",
  "persistence",
  "tape_gbt_2",
  "bars_gbt_2",
] as const;
export type Model = (typeof models)[number];
export const names: Record<Model, string> = {
  "tape_logistic_0.01": "Bars + trade tape",
  "bars_logistic_0.01": "Bars only",
  persistence: "Volatility persistence",
  tape_gbt_2: "Bars + tape · boosted trees",
  bars_gbt_2: "Bars · boosted trees",
};
export const colors = ["#2459b3", "#984700", "#526477"];
export type Forecast = {
  issue_utc: string;
  target_rv: number;
  event: number;
  past_rv24h: number;
} & Record<Model, number>;
export interface Metrics {
  windows: number;
  events: number;
  prevalence: number;
  average_precision: number;
  alert_cutoff: number;
  alerts: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  precision: number | null;
  recall: number | null;
  false_alerts_per_day: number;
  brier: number | null;
}
export interface Holdout {
  selected_tape: Model;
  matched_twin: Model;
  metrics: Record<Model, Metrics>;
  paired_tape_minus_matched_bars: {
    delta_ap: number;
    percentile_95: number[];
    blocks: number;
    draws: number;
  };
}
export interface Case {
  issue_utc: string;
  end_utc: string;
  stress_threshold: number;
  score: number;
  feature_values: Record<string, number>;
}
export type Cases = Record<"first_alert" | "largest_missed_event", Case>;
export interface Boundary {
  issue_utc: string;
  end_utc: string;
  model: Model;
  score: number;
  alert_cutoff: number;
  stress_threshold: number;
  alert: boolean;
}
export const stamp = (value: string | number) => new Date(value).toISOString();
export const time = (value: string | number) =>
  new Date(value).toISOString().slice(11, 16);
export const date = (value: string | number) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
export const number = (value: number) => value.toLocaleString("en-US");
export const variance = (value: number) => value.toExponential(3);
export const scoreText = (value: number, model: Model) =>
  model === "persistence" ? variance(value) : value.toFixed(4);
export const percent = (value: number | null) =>
  value === null ? "—" : `${(value * 100).toFixed(1)}%`;
export const isAlert = (score: number, cutoff: number) => score > cutoff;
export function outcome(row: Forecast, model: Model, cutoff: number) {
  if (isAlert(row[model], cutoff))
    return row.event ? "Stress detected" : "False alarm";
  return row.event ? "Missed stress" : "Quiet window";
}
export function operatingPoint(rows: Forecast[], model: Model, cutoff: number) {
  const events = rows.filter((row) => row.event === 1).length;
  const alerts = rows.filter((row) => isAlert(row[model], cutoff));
  const tp = alerts.filter((row) => row.event === 1).length;
  return {
    alerts: alerts.length,
    tp,
    fp: alerts.length - tp,
    fn: events - tp,
    precision: alerts.length ? tp / alerts.length : null,
    recall: events ? tp / events : null,
  };
}
export function precisionRecall(rows: Forecast[], model: Model) {
  const sorted = [...rows].sort((a, b) => b[model] - a[model]);
  const total = rows.reduce((sum, row) => sum + row.event, 0);
  if (!total) return { points: [], ap: null };
  let hits = 0;
  let previousHits = 0;
  let ap = 0;
  const points: { recall: number; precision: number }[] = [];
  sorted.forEach((row, index) => {
    hits += row.event;
    if (
      index === sorted.length - 1 ||
      row[model] !== sorted[index + 1][model]
    ) {
      const precision = hits / (index + 1);
      ap += ((hits - previousHits) * precision) / total;
      points.push({ recall: hits / total, precision });
      previousHits = hits;
    }
  });
  return { points, ap };
}
export const demoSteps = [
  "trades",
  "forecast",
  "provenance",
  "results",
  "tradeoff",
] as const;
export type DemoStep = (typeof demoSteps)[number];
export type View = "replay" | "comparison" | "data" | "demo";
export type DemoSession = {
  concentrated: boolean;
  vote: "Warn" | "Hold" | null;
  phase: "vote" | "decision" | "outcome";
};
export const freshDemo = (): DemoSession => ({
  concentrated: false,
  vote: null,
  phase: "vote",
});
export const pipelineStages = [
  "Source archives",
  "Spark preparation",
  "Forecast construction",
  "Published result",
  "Execution evidence",
] as const;
export type PipelineStage = (typeof pipelineStages)[number];
function isDemoStep(value: string | null | undefined): value is DemoStep {
  return demoSteps.includes(value as DemoStep);
}
export function eventOverlap(rows: Forecast[], report: Holdout) {
  const groups = [
    { label: "Both models", rows: [] as Forecast[] },
    { label: "Bars alone", rows: [] as Forecast[] },
    { label: "Tape alone", rows: [] as Forecast[] },
    { label: "Neither model", rows: [] as Forecast[] },
  ];
  const tape = report.selected_tape;
  const bars = report.matched_twin;
  for (const row of rows.filter((row) => row.event === 1)) {
    const tapeAlert = isAlert(row[tape], report.metrics[tape].alert_cutoff);
    const barsAlert = isAlert(row[bars], report.metrics[bars].alert_cutoff);
    if (tapeAlert && barsAlert) groups[0].rows.push(row);
    else if (barsAlert) groups[1].rows.push(row);
    else if (tapeAlert) groups[2].rows.push(row);
    else groups[3].rows.push(row);
  }
  return groups;
}
export function readRoute(hash: string) {
  const [path, query] = hash.replace(/^#\/?/, "").split("?");
  const params = new URLSearchParams(query);
  const [page, step] = path.split("/");
  const view: View =
    page === "demo"
      ? "demo"
      : page === "comparison" || page === "data"
        ? page
        : "replay";
  const returnTo = params.get("returnTo");
  const stage = params.get("stage") as PipelineStage;
  const candidate = params.get("model") as Model;
  return {
    view,
    ...(view === "demo"
      ? { demoStep: isDemoStep(step) ? step : demoSteps[0] }
      : {}),
    ...(isDemoStep(returnTo) ? { returnTo } : {}),
    ...(view === "data" && pipelineStages.includes(stage) ? { stage } : {}),
    model: models.includes(candidate) ? candidate : models[0],
    at: Number.isFinite(Date.parse(params.get("at") || ""))
      ? stamp(params.get("at")!)
      : "2024-05-01T07:30:00.000Z",
  };
}
export function routeHash(
  view: View,
  at: string,
  model: Model,
  options: { returnTo?: DemoStep; stage?: PipelineStage } = {},
) {
  const params = new URLSearchParams({ at: stamp(at), model });
  if (options.returnTo) params.set("returnTo", options.returnTo);
  if (options.stage) params.set("stage", options.stage);
  return `#/${view}?${params}`;
}
export const demoHash = (step: DemoStep) => `#/demo/${step}`;
