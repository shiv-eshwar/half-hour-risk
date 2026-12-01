import { useEffect, useMemo, useState } from "react";
import { ForecastRecord } from "./ForecastRecord";
import { ScoreHistory } from "./ScoreHistory";
import {
  date,
  isAlert,
  models,
  names,
  number,
  outcome,
  scoreText,
  stamp,
  time,
  variance,
} from "./domain";
import type { Cases, Forecast, Holdout, Model } from "./domain";
import { Modal, Source } from "./common";

interface Props {
  rows: Forecast[];
  report: Holdout;
  cases: Cases;
  at: string;
  model: Model;
  select: (at: string, model?: Model) => void;
}
export default function Replay({
  rows,
  report,
  cases,
  at,
  model,
  select,
}: Props) {
  const [revealed, setRevealed] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [ledger, setLedger] = useState(false);
  const [start, setStart] = useState("2024-05-01");
  const [end, setEnd] = useState("2024-06-30");
  const [filter, setFilter] = useState("All windows");
  const [page, setPage] = useState(0);
  useEffect(() => {
    setRevealed(false);
    setInspecting(false);
  }, [at, model]);
  const index = rows.findIndex((row) => stamp(row.issue_utc) === stamp(at));
  const selected = rows[index];
  const cutoff = report.metrics[model].alert_cutoff;
  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        const day = stamp(row.issue_utc).slice(0, 10);
        const verdict = outcome(row, model, cutoff);
        return (
          day >= start &&
          day <= end &&
          (filter === "All windows" ||
            filter === verdict ||
            (filter === "Warnings issued" && isAlert(row[model], cutoff)) ||
            (filter === "Stress events" && row.event === 1))
        );
      }),
    [rows, start, end, filter, model, cutoff],
  );
  const actualPage = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / 25) - 1),
  );
  const choose = (value: string, nextModel = model) => {
    setRevealed(false);
    setInspecting(false);
    select(value, nextModel);
  };
  if (!selected)
    return (
      <section className="panel">
        <h2>Forecast unavailable</h2>
        <p>Select a published half-hour from the May–June holdout.</p>
        <button onClick={() => choose(cases.first_alert.issue_utc)}>
          Open May 1 case
        </button>
      </section>
    );
  const endTime = Date.parse(selected.issue_utc) + 30 * 60000;
  const alert = isAlert(selected[model], cutoff);
  const threshold = cases.first_alert.stress_threshold;
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="context">
            BTC/USDT spot <span>Historical replay</span>
          </p>
          <h1>Would you issue a volatility warning?</h1>
          <p>Use the completed market data to assess the next 30 minutes.</p>
        </div>
        <button onClick={() => setLedger(true)}>
          Browse all forecasts <span aria-hidden="true">↗</span>
        </button>
      </div>
      <div className="toolbar">
        <div className="segmented" aria-label="Saved case studies">
          {Object.values(cases).map((c) => (
            <button
              key={c.issue_utc}
              aria-pressed={stamp(at) === stamp(c.issue_utc)}
              onClick={() => choose(c.issue_utc)}
            >
              {date(c.issue_utc).replace(" 2024", "")} case
            </button>
          ))}
        </div>
        <label>
          Model
          <select
            value={model}
            onChange={(event) => choose(at, event.target.value as Model)}
          >
            {models.map((m) => (
              <option key={m} value={m}>
                {names[m]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="replay-grid">
        <section className="panel chart-panel">
          <div className="section-top">
            <div>
              <h2>Risk before the decision</h2>
              <p>
                {date(selected.issue_utc)} ·{" "}
                {model === "persistence"
                  ? "Past realized variance"
                  : "Model probability"}{" "}
                · UTC
              </p>
            </div>
            <span className="legend">
              <i />
              {names[model]}
            </span>
          </div>
          <ScoreHistory
            rows={rows}
            at={at}
            model={model}
            cutoff={cutoff}
            select={choose}
          />
        </section>
        <aside className="decision panel">
          <p className="context">
            Forecast issued {time(selected.issue_utc)} UTC
          </p>
          <h2>
            {time(selected.issue_utc)}–{time(endTime)}
          </h2>
          <p>{date(selected.issue_utc)} · Next 30 minutes</p>
          <dl className="score-list">
            <div>
              <dt>
                {model === "persistence" ? "Variance score" : "Model score"}
              </dt>
              <dd className="big-score">{scoreText(selected[model], model)}</dd>
            </div>
            <div>
              <dt>April alert cutoff</dt>
              <dd>{scoreText(cutoff, model)}</dd>
            </div>
          </dl>
          <div className={`decision-state ${alert ? "warning" : "quiet"}`}>
            <span aria-hidden="true">{alert ? "△" : "○"}</span>
            {alert ? "Warning issued" : "No warning issued"}
          </div>
          <p className="small">
            A warning fires when the score is strictly above the model’s April
            cutoff.
          </p>
          <button
            className="primary full"
            onClick={() => setRevealed((value) => !value)}
          >
            {revealed ? "Hide outcome" : "Reveal outcome"}
          </button>
          <button className="full" onClick={() => setInspecting(true)}>
            Inspect record
          </button>
        </aside>
      </div>
      {revealed && (
        <section className="outcome panel" aria-live="polite">
          <div>
            <p className="context">Outcome measured at {time(endTime)} UTC</p>
            <h2>{outcome(selected, model, cutoff)}</h2>
            <p>
              {selected.event
                ? "The next half-hour exceeded the training stress threshold."
                : "The next half-hour stayed below the training stress threshold."}
            </p>
          </div>
          <dl>
            <div>
              <dt>Observed realized variance</dt>
              <dd>{variance(selected.target_rv)}</dd>
            </div>
            <div>
              <dt>Training stress threshold</dt>
              <dd>{variance(threshold)}</dd>
            </div>
          </dl>
          <p className="small">
            The April score cutoff determined whether to warn. The January–March
            variance threshold determined whether stress occurred. Variance is
            the sum of squared one-minute log returns.
          </p>
        </section>
      )}
      <div className="footnote">
        <span>243,917,258 aggregate trades → 2,928 held-out decisions</span>
        <Source name="forecasts.json">Inspect data</Source>
      </div>
      {inspecting && (
        <Modal
          title="Inspect forecast record"
          close={() => setInspecting(false)}
        >
          <ForecastRecord
            selected={selected}
            model={model}
            report={report}
            cases={cases}
            revealed={revealed}
          />
        </Modal>
      )}
      {ledger && (
        <Modal title="Historical results" close={() => setLedger(false)}>
          <p>
            All outcomes here are known. Select a half-hour to examine it in
            replay.
          </p>
          <div className="filters">
            <label>
              From, UTC
              <input
                type="date"
                min="2024-05-01"
                max="2024-06-30"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <label>
              Through, UTC
              <input
                type="date"
                min="2024-05-01"
                max="2024-06-30"
                value={end}
                onChange={(e) => {
                  setEnd(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <label>
              Model
              <select
                value={model}
                onChange={(e) => {
                  choose(at, e.target.value as Model);
                  setPage(0);
                }}
              >
                {models.map((m) => (
                  <option value={m} key={m}>
                    {names[m]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Outcome
              <select
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(0);
                }}
              >
                {[
                  "All windows",
                  "Warnings issued",
                  "Stress events",
                  "Stress detected",
                  "Missed stress",
                  "False alarm",
                  "Quiet window",
                ].map((label) => (
                  <option key={label}>{label}</option>
                ))}
              </select>
            </label>
          </div>
          {start > end && (
            <p role="alert">Choose an end date on or after the start date.</p>
          )}
          <p>
            {number(filtered.length)} matching half-hours · Cutoff{" "}
            {scoreText(cutoff, model)}
          </p>
          <div className="table-scroll">
            <table>
              <caption>May–June 2024 forecast ledger, UTC</caption>
              <thead>
                <tr>
                  <th>Issued, UTC</th>
                  <th>Score</th>
                  <th>Realized variance</th>
                  <th>Outcome</th>
                  <th>Replay</th>
                </tr>
              </thead>
              <tbody>
                {filtered
                  .slice(actualPage * 25, actualPage * 25 + 25)
                  .map((row) => (
                    <tr key={row.issue_utc}>
                      <td>
                        {date(row.issue_utc)} {time(row.issue_utc)}
                      </td>
                      <td>{scoreText(row[model], model)}</td>
                      <td>{variance(row.target_rv)}</td>
                      <td>{outcome(row, model, cutoff)}</td>
                      <td>
                        <button
                          onClick={() => {
                            choose(row.issue_utc);
                            setLedger(false);
                          }}
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {!filtered.length && (
            <p role="status">
              No half-hours match. Change the dates or outcome filter.
            </p>
          )}
          <div className="chart-footer">
            <span>
              Page {actualPage + 1} of{" "}
              {Math.max(1, Math.ceil(filtered.length / 25))}
            </span>
            <div className="button-row">
              <button
                disabled={actualPage === 0}
                onClick={() => setPage(actualPage - 1)}
              >
                Previous page
              </button>
              <button
                disabled={(actualPage + 1) * 25 >= filtered.length}
                onClick={() => setPage(actualPage + 1)}
              >
                Next page
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
