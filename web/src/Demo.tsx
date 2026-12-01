import { useEffect, useRef, useState } from "react";
import { Evidence, Modal, Source, Status } from "./common";
import { useAsset } from "./data";
import { ForecastRecord } from "./ForecastRecord";
import { ScoreHistory } from "./ScoreHistory";
import { EventOverlap } from "./EventOverlap";
import {
  date,
  demoHash,
  demoSteps,
  isAlert,
  number,
  outcome,
  routeHash,
  scoreText,
  stamp,
  time,
  variance,
} from "./domain";
import type {
  Cases,
  DemoSession,
  DemoStep,
  Forecast,
  Holdout,
  PipelineStage,
  View,
} from "./domain";

const titles: Record<DemoStep, string> = {
  trades: "What can a price bar hide?",
  forecast: "Would you issue the warning?",
  provenance: "Where did that number come from?",
  results: "Did the extra data help?",
  tradeoff: "Was the tape worth processing?",
};
const labels = [
  "Trade sizes",
  "Issue a warning",
  "Trace the number",
  "Compare models",
  "Weigh the cost",
];

export default function Demo({
  rows,
  report,
  cases,
  step,
  session,
  update,
  restart,
}: {
  rows: Forecast[];
  report: Holdout;
  cases: Cases;
  step: DemoStep;
  session: DemoSession;
  update: (value: DemoSession) => void;
  restart: () => void;
}) {
  const [inspection, setInspection] = useState<"record" | "cutoff" | null>(
    null,
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const manifest = useAsset("manifest.json");
  const quality = useAsset("data_quality.json");
  const current = demoSteps.indexOf(step);
  const model = report.selected_tape;
  const tape = report.metrics[model];
  const bars = report.metrics[report.matched_twin];
  const selected = rows.find(
    (row) => stamp(row.issue_utc) === stamp(cases.first_alert.issue_utc),
  );
  const cutoff = tape.alert_cutoff;
  const paired = report.paired_tape_minus_matched_bars;
  useEffect(() => {
    setInspection(null);
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);
  if (!selected)
    return (
      <section className="panel">
        <h1>Demo forecast unavailable</h1>
        <p>The saved May case must match a forecast row.</p>
      </section>
    );
  const issued = Date.parse(selected.issue_utc);
  const revealed = session.phase === "outcome";
  const decided = session.phase !== "vote";
  const buys = session.concentrated ? [7, 1] : [4, 4];
  const prints = [...buys, 4, 4];
  const sumSquares = prints.reduce((sum, value) => sum + value * value, 0);
  const drill = (view: View, at = selected.issue_utc, stage?: PipelineStage) =>
    routeHash(view, at, model, { returnTo: step, ...(stage ? { stage } : {}) });
  const sourceFiles = manifest.data?.files;
  const barsBytes = sourceFiles
    ?.filter((file) => file.group !== "tape")
    .reduce((sum, file) => sum + file.zip_bytes, 0);
  const allBytes = sourceFiles?.reduce((sum, file) => sum + file.zip_bytes, 0);
  return (
    <article className="demo">
      <nav className="demo-progress" aria-label="Five-minute demo steps">
        {demoSteps.map((value, index) => (
          <a
            key={value}
            href={demoHash(value)}
            aria-current={step === value ? "step" : undefined}
          >
            <span>{index + 1}</span>
            {labels[index]}
          </a>
        ))}
      </nav>
      <div className="demo-heading">
        <h1 ref={heading} tabIndex={-1}>
          {titles[step]}
        </h1>
        <button onClick={restart}>Restart demo</button>
      </div>

      {step === "trades" && (
        <>
          <p className="demo-intro">
            Same price bar. Same traded value. A different distribution of trade
            sizes.
          </p>
          <div className="demo-surface trade-experiment">
            <section>
              <div className="demo-section-title">
                <h2>Four trades at the same price</h2>
                <span>Worked example</span>
              </div>
              <figure
                className="trade-bars"
                aria-label="Four trade values on a shared scale from zero to eight quote-value units"
              >
                {prints.map((value, index) => (
                  <div className="trade-row" key={index}>
                    <span>
                      {index < 2 ? "Buy" : "Sell"} {(index % 2) + 1}
                    </span>
                    <div
                      className={`trade-track ${index < 2 ? "buy" : "sell"}`}
                    >
                      <div style={{ width: `${(value / 8) * 100}%` }} />
                    </div>
                    <strong>{value}</strong>
                  </div>
                ))}
                <figcaption>
                  Quote-value units · Common scale 0–8 · One fill per trade
                </figcaption>
              </figure>
              <button
                className="primary"
                onClick={() =>
                  update({ ...session, concentrated: !session.concentrated })
                }
              >
                {session.concentrated
                  ? "Restore equal buys"
                  : "Concentrate the buys"}
              </button>
            </section>
            <aside className="trade-result" aria-live="polite">
              <h2>The ordinary bar</h2>
              <dl className="demo-facts">
                <div>
                  <dt>Price · Open / high / low / close</dt>
                  <dd>Identical</dd>
                </div>
                <div>
                  <dt>Total traded value</dt>
                  <dd>16</dd>
                </div>
                <div>
                  <dt>Buy value</dt>
                  <dd>8</dd>
                </div>
                <div>
                  <dt>Trade count</dt>
                  <dd>4</dd>
                </div>
              </dl>
              <div className="squared-result">
                <span>Sum of squared trade values</span>
                <strong>{sumSquares}</strong>
                <p>
                  {prints.map((value) => `${value}²`).join(" + ")} ={" "}
                  {sumSquares}
                </p>
              </div>
            </aside>
          </div>
          <p className="demo-takeaway">
            What information would we lose by throwing away the individual
            trades?
          </p>
          <details>
            <summary>View worked-example chart data</summary>
            <table>
              <caption>
                Same-price trades, one fill each, in quote-value units
              </caption>
              <thead>
                <tr>
                  <th>Configuration</th>
                  <th>Buys</th>
                  <th>Sells</th>
                  <th>Total</th>
                  <th>Buy value</th>
                  <th>Trades</th>
                  <th>Squared sum</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>Equal buys</th>
                  <td>4, 4</td>
                  <td>4, 4</td>
                  <td>16</td>
                  <td>8</td>
                  <td>4</td>
                  <td>64</td>
                </tr>
                <tr>
                  <th>Concentrated buys</th>
                  <td>7, 1</td>
                  <td>4, 4</td>
                  <td>16</td>
                  <td>8</td>
                  <td>4</td>
                  <td>82</td>
                </tr>
              </tbody>
            </table>
          </details>
        </>
      )}

      {step === "forecast" && (
        <>
          <p className="demo-intro">
            {date(selected.issue_utc)} · {time(issued)} UTC · Assess the
            following 30 minutes using completed market data.
          </p>
          <div className="demo-forecast-grid">
            <section className="demo-surface demo-history">
              <h2>Earlier model scores</h2>
              <ScoreHistory
                rows={rows}
                at={selected.issue_utc}
                model={model}
                cutoff={cutoff}
                guided
                hideCurrent={!decided}
              />
            </section>
            <aside className="demo-surface demo-decision" aria-live="polite">
              {!decided ? (
                <>
                  <h2>What is your call?</h2>
                  <p>
                    Will the next half-hour exceed the training stress
                    threshold?
                  </p>
                  <div
                    className="demo-vote"
                    role="group"
                    aria-label="Audience decision"
                  >
                    {(["Warn", "Hold"] as const).map((vote) => (
                      <button
                        key={vote}
                        aria-pressed={session.vote === vote}
                        onClick={() => update({ ...session, vote })}
                      >
                        {vote}
                      </button>
                    ))}
                  </div>
                  <p>
                    {session.vote
                      ? `Your call is ${session.vote.toLowerCase()}.`
                      : "Make a call, or skip the vote."}
                  </p>
                  <button
                    className="primary full"
                    onClick={() => update({ ...session, phase: "decision" })}
                  >
                    Show model decision
                  </button>
                </>
              ) : (
                <>
                  <h2>
                    {time(issued)}–{time(issued + 1800000)} UTC
                  </h2>
                  {session.vote && (
                    <p>Your call was {session.vote.toLowerCase()}.</p>
                  )}
                  <dl className="demo-score">
                    <div>
                      <dt>Saved model score</dt>
                      <dd>{scoreText(selected[model], model)}</dd>
                    </div>
                    <div>
                      <dt>April cutoff</dt>
                      <dd>{scoreText(cutoff, model)}</dd>
                    </div>
                  </dl>
                  <div
                    className={`decision-state ${isAlert(selected[model], cutoff) ? "warning" : "quiet"}`}
                  >
                    {isAlert(selected[model], cutoff)
                      ? "△ Warning issued"
                      : "○ No warning issued"}
                  </div>
                  {!revealed ? (
                    <button
                      className="primary full"
                      onClick={() => update({ ...session, phase: "outcome" })}
                    >
                      Reveal outcome
                    </button>
                  ) : (
                    <div className="demo-outcome">
                      <h3>{outcome(selected, model, cutoff)}</h3>
                      <p>Measured at {time(issued + 1800000)} UTC</p>
                      <dl>
                        <div>
                          <dt>Observed variance</dt>
                          <dd>{variance(selected.target_rv)}</dd>
                        </div>
                        <div>
                          <dt>Training stress threshold</dt>
                          <dd>
                            {variance(cases.first_alert.stress_threshold)}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}
                  <button
                    className="full"
                    onClick={() => setInspection("record")}
                  >
                    Inspect this forecast
                  </button>
                </>
              )}
            </aside>
          </div>
        </>
      )}

      {step === "provenance" && (
        <>
          <p className="demo-intro">
            Follow the {time(issued)} UTC forecast from exchange records to the
            value on screen. Saved Spark run.
          </p>
          <section className="demo-surface">
            <ol className="demo-lineage">
              <li>
                <a href={drill("data", selected.issue_utc, "Source archives")}>
                  Binance archives
                </a>
                <p>18 monthly files</p>
                <span>Publisher checksums</span>
              </li>
              <li>
                <a
                  href={drill("data", selected.issue_utc, "Spark preparation")}
                >
                  Spark minute aggregation
                </a>
                {quality.data ? (
                  <p>{number(quality.data.trade_rows)} trades</p>
                ) : (
                  <Status error={quality.error} retry={quality.retry} />
                )}
                <span>Audited and reconciled</span>
              </li>
              <li>
                <a
                  href={drill(
                    "data",
                    selected.issue_utc,
                    "Forecast construction",
                  )}
                >
                  Completed features
                </a>
                <p>18 model inputs</p>
                <span>Price, flow and trade sizes</span>
              </li>
              <li>
                <strong>Saved MLlib forecast</strong>
                <p>{time(issued)} UTC</p>
                <span>{model}</span>
              </li>
            </ol>
            <div className="demo-record-strip">
              <div>
                <span>Exact forecast timestamp</span>
                <strong>{stamp(selected.issue_utc)}</strong>
              </div>
              <div>
                <span>Saved model score</span>
                <button
                  className="value-button"
                  onClick={() => setInspection("record")}
                >
                  {selected[model]}
                </button>
              </div>
              <div>
                <span>April cutoff</span>
                <button
                  className="value-button"
                  onClick={() => setInspection("cutoff")}
                >
                  {cutoff}
                </button>
              </div>
            </div>
            <ol className="demo-clock">
              <li>
                <strong>{time(issued - 60000)} minute</strong>
                <span>
                  Last input minute · closes just before {time(issued)}
                </span>
              </li>
              <li>
                <strong>{time(issued)} UTC</strong>
                <span>Issue forecast</span>
              </li>
              <li>
                <strong>{time(issued + 1800000)} UTC</strong>
                <span>Target becomes measurable</span>
              </li>
            </ol>
            <button onClick={() => setInspection("record")}>
              Inspect this forecast
            </button>
          </section>
          <p className="demo-takeaway">
            The browser loads exported study artifacts over local HTTP. The
            timestamp and model field identify this exact forecast row.
          </p>
        </>
      )}

      {step === "results" && (
        <>
          <p className="demo-intro">
            Matched logistic models · {number(tape.windows)} unseen half-hours ·
            May–June 2024
          </p>
          <div className="demo-results-grid">
            <section className="demo-surface">
              <h2>Which stress events did each model catch?</h2>
              <EventOverlap rows={rows} report={report} returnTo={step} />
            </section>
            <aside className="demo-surface demo-results-summary">
              <h2>At the published cutoffs</h2>
              <table>
                <caption>Same model family and regularization</caption>
                <thead>
                  <tr>
                    <th>Measure</th>
                    <th>Bars only</th>
                    <th>Bars + tape</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th>Average precision</th>
                    <td>{bars.average_precision.toFixed(4)}</td>
                    <td>{tape.average_precision.toFixed(4)}</td>
                  </tr>
                  <tr>
                    <th>Events caught</th>
                    <td>
                      {bars.tp} / {bars.events}
                    </td>
                    <td>
                      {tape.tp} / {tape.events}
                    </td>
                  </tr>
                  <tr>
                    <th>False warnings</th>
                    <td>{bars.fp}</td>
                    <td>{tape.fp}</td>
                  </tr>
                </tbody>
              </table>
              <p>
                Average precision measures ranking across cutoffs. Each frozen
                cutoff selects one operating point.
              </p>
              <a className="button-link" href={drill("comparison")}>
                Open full model comparison
              </a>
            </aside>
          </div>
          <p className="demo-takeaway">
            The tape improved ranking. At the published cutoffs, it caught one
            fewer event and raised three fewer false warnings.
          </p>
        </>
      )}

      {step === "tradeoff" && (
        <>
          <p className="demo-intro">
            Put the predictive gain beside the data and processing it requires.
          </p>
          <div className="demo-surface demo-cost-grid">
            <section>
              <h2>Compressed source archives</h2>
              {!sourceFiles ||
              barsBytes === undefined ||
              allBytes === undefined ? (
                <Status error={manifest.error} retry={manifest.retry} />
              ) : (
                <>
                  <figure
                    className="cost-chart"
                    aria-label="Compressed archive bytes for bars only and bars with trade tape, on the same linear scale"
                  >
                    <div>
                      <span>Bars only</span>
                      <strong>{(barsBytes / 1e6).toFixed(2)} MB</strong>
                      <div className="cost-track">
                        <div
                          style={{ width: `${(barsBytes / allBytes) * 100}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <span>Bars + tape</span>
                      <strong>{(allBytes / 1e9).toFixed(2)} GB</strong>
                      <div className="cost-track">
                        <div style={{ width: "100%" }} />
                      </div>
                    </div>
                    <figcaption>
                      {Math.round(allBytes / barsBytes)}× the compressed input ·
                      Shared linear scale
                    </figcaption>
                  </figure>
                  <details>
                    <summary>View archive-size chart data</summary>
                    <table>
                      <caption>
                        Compressed inputs from the source manifest
                      </caption>
                      <thead>
                        <tr>
                          <th>Input</th>
                          <th>Bytes</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <th>Bars only</th>
                          <td>{number(barsBytes)}</td>
                        </tr>
                        <tr>
                          <th>Bars + tape</th>
                          <td>{number(allBytes)}</td>
                        </tr>
                      </tbody>
                    </table>
                    <Source name="manifest.json" />
                  </details>
                </>
              )}
            </section>
            <aside className="demo-cost-result">
              <h2>Incremental ranking gain</h2>
              <strong className="demo-delta">
                +{paired.delta_ap.toFixed(5)} AP
              </strong>
              <p>
                95% paired interval
                <br />
                <strong>
                  +{paired.percentile_95[0].toFixed(6)} to +
                  {paired.percentile_95[1].toFixed(5)}
                </strong>
              </p>
              <p>
                {paired.draws.toLocaleString()} paired resamples of{" "}
                {paired.blocks} UTC test days.
              </p>
              <Source name="holdout.json">Inspect uncertainty evidence</Source>
            </aside>
          </div>
          <p className="demo-takeaway">
            A modest ranking gain with a measurable data cost. The interval’s
            lower end is effectively zero. Evidence covers 61 days on one venue.
          </p>
          <div className="demo-followups">
            <a href={drill("replay", cases.largest_missed_event.issue_utc)}>
              Inspect the largest missed event
            </a>
            <a href={drill("data", selected.issue_utc, "Execution evidence")}>
              Spark scaling and checkpoint evidence
            </a>
            <a href={drill("comparison")}>Full model comparison</a>
          </div>
        </>
      )}

      <nav className="demo-controls" aria-label="Demo navigation">
        <button
          disabled={current === 0}
          onClick={() => {
            location.hash = demoHash(demoSteps[current - 1]);
          }}
        >
          Back
        </button>
        <span>
          {current + 1} of {demoSteps.length} · Five-minute demo
        </span>
        <button
          className="primary"
          disabled={current === demoSteps.length - 1}
          onClick={() => {
            location.hash = demoHash(demoSteps[current + 1]);
          }}
        >
          Next
        </button>
      </nav>
      {inspection && (
        <Modal
          title={
            inspection === "record"
              ? "Inspect forecast record"
              : "Inspect April cutoff"
          }
          close={() => setInspection(null)}
        >
          {inspection === "record" ? (
            <ForecastRecord
              selected={selected}
              model={model}
              report={report}
              cases={cases}
              revealed={revealed}
            />
          ) : (
            <>
              <p>
                Model <strong>{model}</strong> · April-calibrated cutoff{" "}
                <strong>{cutoff}</strong>
              </p>
              <p>
                The decision compares the full-precision score with this cutoff
                using a strict greater-than comparison.
              </p>
              <Source name="holdout.json" />
              <Evidence value={{ model, alert_cutoff: cutoff }} />
            </>
          )}
        </Modal>
      )}
    </article>
  );
}
