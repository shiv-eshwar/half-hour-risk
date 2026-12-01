import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validate } from "./data.ts";
import type { Asset } from "./data.ts";
import {
  models,
  demoHash,
  demoSteps,
  eventOverlap,
  freshDemo,
  isAlert,
  operatingPoint,
  outcome,
  precisionRecall,
  readRoute,
  routeHash,
  stamp,
} from "./domain.ts";
import type { Forecast, Holdout, Cases } from "./domain.ts";
const read = (name: string) =>
  JSON.parse(
    readFileSync(new URL(`../public/data/${name}`, import.meta.url), "utf8"),
  );
const rows: Forecast[] = read("forecasts.json");
const report: Holdout = read("holdout.json");
const cases: Cases = read("case_studies.json");
test("all five models reproduce published AP and warning decisions from exported rows", () => {
  assert.equal(rows.length, 2928);
  for (const model of models) {
    const stats = report.metrics[model];
    assert.ok(
      Math.abs(precisionRecall(rows, model).ap! - stats.average_precision) <
        1e-14,
    );
    const actual = operatingPoint(rows, model, stats.alert_cutoff);
    for (const key of ["alerts", "tp", "fp", "fn"] as const)
      assert.equal(actual[key], stats[key], `${model} ${key}`);
  }
});
test("published case scores and observed outcomes match exact timestamp joins", () => {
  for (const c of Object.values(cases)) {
    const row = rows.find((r) => stamp(r.issue_utc) === stamp(c.issue_utc))!;
    assert.equal(row["tape_logistic_0.01"], c.score);
    assert.equal(row.event, 1);
  }
  const first = rows.find(
    (r) => stamp(r.issue_utc) === stamp(cases.first_alert.issue_utc),
  )!;
  const missed = rows.find(
    (r) => stamp(r.issue_utc) === stamp(cases.largest_missed_event.issue_utc),
  )!;
  assert.equal(
    outcome(first, models[0], report.metrics[models[0]].alert_cutoff),
    "Stress detected",
  );
  assert.equal(
    outcome(missed, models[0], report.metrics[models[0]].alert_cutoff),
    "Missed stress",
  );
});
test("equality stays below the alert gate and zero-warning precision is unavailable", () => {
  assert.equal(isAlert(0.30116656604104175, 0.30116656604104175), false);
  const actual = operatingPoint(rows, models[0], 1);
  assert.equal(actual.alerts, 0);
  assert.equal(actual.precision, null);
});
test("tied scores enter precision–recall together", () => {
  const tied = [0, 1].map(
    (event) => ({ event, "tape_logistic_0.01": 0.5 }) as Forecast,
  );
  const actual = precisionRecall(tied, models[0]);
  assert.deepEqual(actual.points, [{ recall: 1, precision: 0.5 }]);
  assert.equal(actual.ap, 0.5);
  assert.equal(precisionRecall([{ ...tied[0], event: 0 }], models[0]).ap, null);
});
test("case URL normalizes UTC and retains model and view across refresh", () => {
  const hash = routeHash("data", "2024-05-01T09:30:00+02:00", "persistence");
  assert.deepEqual(readRoute(hash), {
    view: "data",
    at: "2024-05-01T07:30:00.000Z",
    model: "persistence",
  });
  assert.equal(
    readRoute("#/replay?at=broken&model=unknown").at,
    "2024-05-01T07:30:00.000Z",
  );
});
test("archive-boundary record has a forecast and no outcome fields", () => {
  const boundary = read("archive-boundary-forecast.json");
  assert.equal(stamp(boundary.issue_utc), "2024-07-01T00:00:00.000Z");
  assert.equal(typeof boundary.score, "number");
  assert.equal(boundary.target_rv, undefined);
  assert.equal(boundary.event, undefined);
});

test("all served evidence passes validation and malformed evidence is rejected", () => {
  const assets: Asset[] = [
    "forecasts.json",
    "holdout.json",
    "case_studies.json",
    "manifest.json",
    "data_quality.json",
    "archive-boundary-forecast.json",
    "validation.json",
    "streaming.json",
    "reproduction.json",
    "scaling/1m-local-4-p24.json",
    "scaling/3m-local-4-p24.json",
    "scaling/6m-local-4-p24.json",
  ];
  for (const asset of assets)
    assert.doesNotThrow(() => validate(asset, read(asset)));
  assert.throws(
    () => validate("forecasts.json", [rows[0], rows[0]]),
    /Duplicate/,
  );
  assert.throws(() => validate("case_studies.json", {}));
  const malformed = structuredClone(report);
  delete (
    malformed.metrics[models[0]] as Partial<
      (typeof report.metrics)[(typeof models)[0]]
    >
  ).precision;
  assert.throws(() => validate("holdout.json", malformed));
});

test("event overlap accounts for all held-out events at the frozen model cutoffs", () => {
  const groups = eventOverlap(rows, report);
  assert.deepEqual(
    groups.map((group) => group.rows.length),
    [23, 1, 0, 59],
  );
  assert.equal(groups[1].rows[0].issue_utc, "2024-06-11T02:00:00+00:00");
  const tape = report.metrics[report.selected_tape];
  const bars = report.metrics[report.matched_twin];
  assert.equal(groups[0].rows.length + groups[2].rows.length, tape.tp);
  assert.equal(groups[0].rows.length + groups[1].rows.length, bars.tp);
  assert.equal(groups.flatMap((group) => group.rows).length, tape.events);
  const atCutoff = {
    ...rows[0],
    event: 1,
    [report.selected_tape]: tape.alert_cutoff,
    [report.matched_twin]: bars.alert_cutoff,
  };
  assert.equal(eventOverlap([atCutoff], report)[3].rows.length, 1);
});

test("demo steps and evidence return routes survive refresh with safe defaults", () => {
  for (const step of demoSteps) {
    assert.equal(readRoute(demoHash(step)).demoStep, step);
    const drill = routeHash(
      "data",
      cases.first_alert.issue_utc,
      report.selected_tape,
      { returnTo: step, stage: "Execution evidence" },
    );
    const route = readRoute(drill);
    assert.equal(route.returnTo, step);
    assert.equal(route.stage, "Execution evidence");
    assert.ok(!drill.includes("undefined"));
  }
  assert.equal(readRoute("#/demo").demoStep, "trades");
  assert.equal(readRoute("#/demo/unknown").demoStep, "trades");
  assert.equal(
    readRoute("#/data?returnTo=unknown&stage=unknown").returnTo,
    undefined,
  );
  assert.equal(
    readRoute("#/data?returnTo=unknown&stage=unknown").stage,
    undefined,
  );
  const session = freshDemo();
  session.phase = "outcome";
  session.vote = "Warn";
  session.concentrated = true;
  assert.deepEqual(freshDemo(), {
    phase: "vote",
    vote: null,
    concentrated: false,
  });
});
