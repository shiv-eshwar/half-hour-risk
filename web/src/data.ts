import { useEffect, useState } from "react";
import { models } from "./domain.ts";
import type { Boundary, Cases, Forecast, Holdout, Model } from "./domain";
export interface SourceFile {
  name: string;
  month: string;
  group: string;
  url: string;
  sha256: string;
  rows: number;
  zip_bytes: number;
  csv_bytes: number;
}
export interface Quality {
  trade_rows: number;
  btc_bars: { rows: number; unique_minutes: number; invalid_rows: number };
  eth_bars: { rows: number; unique_minutes: number; invalid_rows: number };
  reconciliation: {
    reconciled_btc_minutes: number;
    native_fills: number;
    accepted_prints: number;
  };
  splits: {
    split: string;
    windows: number;
    first_utc: string;
    last_utc: string;
  }[];
}
export interface Benchmark {
  months: number;
  prints: number;
  median_seconds: number;
  master: string;
  shuffle_partitions: number;
  seconds: number[];
  warmups: number;
}
export interface Assets {
  "forecasts.json": Forecast[];
  "holdout.json": Holdout;
  "case_studies.json": Cases;
  "manifest.json": { files: SourceFile[] };
  "data_quality.json": Quality;
  "archive-boundary-forecast.json": Boundary;
  "validation.json": {
    train_stress_threshold: number;
    train_windows: number;
    train_events: number;
    validation: Record<string, unknown>;
  };
  "streaming.json": {
    evaluated_minutes: number;
    evaluated_prints: number;
    watermark_minutes: number;
    dropped_by_watermark: number;
    different_integer_windows: number;
    max_scaled_moment_error: number;
    query_progress_by_start: { input_rows: number }[][];
  };
  "reproduction.json": {
    matched_forecast_windows: number;
    largest_absolute_forecast_score_difference: number;
  };
  "scaling/1m-local-4-p24.json": Benchmark;
  "scaling/3m-local-4-p24.json": Benchmark;
  "scaling/6m-local-4-p24.json": Benchmark;
}
export type Asset = keyof Assets;
const cache = new Map<Asset, unknown>();
const pending = new Map<Asset, Promise<unknown>>();
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("Expected an object");
  return value as Record<string, unknown>;
}
function numeric(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value))
    throw Error("Expected a finite number");
}
function fields(value: unknown, keys: string[]) {
  const obj = record(value);
  keys.forEach((key) => numeric(obj[key]));
  return obj;
}
function timestamp(value: unknown) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value)))
    throw Error("Invalid UTC timestamp");
}
function array(value: unknown) {
  if (!Array.isArray(value) || !value.length) throw Error("Expected records");
  return value as unknown[];
}
export function validate(name: Asset, value: unknown) {
  if (name === "forecasts.json") {
    const seen = new Set<string>();
    array(value).forEach((row) => {
      const obj = fields(row, [...models, "target_rv", "past_rv24h", "event"]);
      timestamp(obj.issue_utc);
      if (obj.event !== 0 && obj.event !== 1)
        throw Error("Invalid event label");
      const key = new Date(obj.issue_utc as string).toISOString();
      if (seen.has(key)) throw Error("Duplicate forecast timestamp");
      seen.add(key);
    });
    return;
  }
  const obj = record(value);
  switch (name) {
    case "holdout.json": {
      const metrics = record(obj.metrics);
      models.forEach((model) => {
        const metric = fields(metrics[model], [
          "windows",
          "events",
          "average_precision",
          "alert_cutoff",
          "alerts",
          "tp",
          "fp",
          "fn",
          "tn",
          "prevalence",
          "false_alerts_per_day",
        ]);
        ["precision", "recall", "brier"].forEach((key) => {
          if (metric[key] !== null) numeric(metric[key]);
        });
      });
      const paired = fields(obj.paired_tape_minus_matched_bars, [
        "delta_ap",
        "blocks",
        "draws",
      ]);
      array(paired.percentile_95).forEach(numeric);
      if ((paired.percentile_95 as unknown[]).length !== 2)
        throw Error("Expected two interval endpoints");
      break;
    }
    case "case_studies.json":
      ["first_alert", "largest_missed_event"].forEach((key) => {
        const c = fields(obj[key], ["stress_threshold", "score"]);
        timestamp(c.issue_utc);
        timestamp(c.end_utc);
        const features = Object.values(record(c.feature_values));
        if (features.length !== 18) throw Error("Expected 18 case features");
        features.forEach(numeric);
      });
      break;
    case "manifest.json":
      array(obj.files).forEach((file) => {
        const f = fields(file, ["rows", "zip_bytes", "csv_bytes"]);
        ["name", "month", "group", "url", "sha256"].forEach((key) => {
          if (typeof f[key] !== "string") throw Error("Invalid source field");
        });
        if (
          !String(f.url).startsWith("https://data.binance.vision/") ||
          !/^[a-f0-9]{64}$/.test(String(f.sha256))
        )
          throw Error("Invalid publisher evidence");
      });
      break;
    case "data_quality.json":
      fields(obj, ["trade_rows"]);
      fields(obj.reconciliation, [
        "reconciled_btc_minutes",
        "native_fills",
        "accepted_prints",
      ]);
      fields(obj.btc_bars, ["rows", "unique_minutes", "invalid_rows"]);
      fields(obj.eth_bars, ["rows", "unique_minutes", "invalid_rows"]);
      array(obj.splits).forEach((split) => {
        const s = fields(split, ["windows"]);
        timestamp(s.first_utc);
        timestamp(s.last_utc);
      });
      break;
    case "archive-boundary-forecast.json":
      fields(obj, ["score", "alert_cutoff", "stress_threshold"]);
      timestamp(obj.issue_utc);
      timestamp(obj.end_utc);
      if (
        !models.includes(obj.model as Model) ||
        typeof obj.alert !== "boolean"
      )
        throw Error("Invalid boundary forecast");
      break;
    case "validation.json":
      fields(obj, ["train_stress_threshold", "train_windows", "train_events"]);
      record(obj.validation);
      break;
    case "streaming.json":
      fields(obj, [
        "evaluated_minutes",
        "evaluated_prints",
        "watermark_minutes",
        "dropped_by_watermark",
        "different_integer_windows",
        "max_scaled_moment_error",
      ]);
      array(obj.query_progress_by_start).forEach((group) =>
        array(group).forEach((batch) => fields(batch, ["input_rows"])),
      );
      break;
    case "reproduction.json":
      fields(obj, [
        "matched_forecast_windows",
        "largest_absolute_forecast_score_difference",
      ]);
      break;
    default:
      fields(obj, [
        "months",
        "prints",
        "median_seconds",
        "shuffle_partitions",
        "warmups",
      ]);
      array(obj.seconds).forEach(numeric);
  }
}
export function assetUrl(name: Asset) {
  return `/data/${name}`;
}
async function load<K extends Asset>(name: K): Promise<Assets[K]> {
  if (cache.has(name)) return cache.get(name) as Assets[K];
  if (!pending.has(name)) {
    const request = fetch(assetUrl(name))
      .then(async (response) => {
        if (!response.ok) throw Error(`HTTP ${response.status}`);
        const value: unknown = await response.json();
        validate(name, value);
        cache.set(name, value);
        return value;
      })
      .catch((error) => {
        throw Error(`${name} could not be loaded. ${error.message}`);
      })
      .finally(() => pending.delete(name));
    pending.set(name, request);
  }
  return pending.get(name) as Promise<Assets[K]>;
}
export function useAsset<K extends Asset>(name: K) {
  const [state, setState] = useState<{ data?: Assets[K]; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState({});
    load(name)
      .then((data) => {
        if (active) setState({ data });
      })
      .catch((error) => {
        if (active) setState({ error: error.message });
      });
    return () => {
      active = false;
    };
  }, [name, attempt]);
  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
