import { Evidence, Source } from "./common";
import { stamp } from "./domain";
import type { Forecast, Model, Holdout, Cases } from "./domain";

export function ForecastRecord({
  selected,
  model,
  report,
  cases,
  revealed,
}: {
  selected: Forecast;
  model: Model;
  report: Holdout;
  cases: Cases;
  revealed: boolean;
}) {
  const cutoff = report.metrics[model].alert_cutoff;
  const caseRecord = Object.values(cases).find(
    (c) => stamp(c.issue_utc) === stamp(selected.issue_utc),
  );
  const visibleRow = revealed
    ? selected
    : Object.fromEntries(
        Object.entries(selected).filter(
          ([key]) => !["event", "target_rv"].includes(key),
        ),
      );
  return (
    <>
      <p>
        Browser request <Source name="forecasts.json" />. Original artifact{" "}
        <code>results/forecasts.csv.gz</code>.
      </p>
      <div className="record-key">
        <span>
          Timestamp <strong>{stamp(selected.issue_utc)}</strong>
        </span>
        <span>
          Selected field <strong>{model}</strong>
        </span>
        <span>
          Saved value <strong>{selected[model]}</strong>
        </span>
      </div>
      <Evidence value={visibleRow} />
      <p>
        April cutoff <strong>{cutoff}</strong> from{" "}
        <Source name="holdout.json" />.
      </p>
      {!revealed && (
        <p className="small">
          Reveal the outcome to display future-derived fields in this record.
        </p>
      )}
      {caseRecord && (
        <details>
          <summary>Saved tape-model feature vector · 18 features</summary>
          <p>
            Published for this case in <Source name="case_studies.json" />. The
            tape logistic model uses this complete vector.
          </p>
          <Evidence value={caseRecord.feature_values} />
        </details>
      )}
    </>
  );
}
