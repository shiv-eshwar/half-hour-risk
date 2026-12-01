import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAsset, assetUrl } from "./data";
import type { Asset, Assets } from "./data";
import type { ReactNode } from "react";
import { Evidence, Source, Status } from "./common";
import { date, number, scoreText, stamp, time } from "./domain";
import type { Forecast, Holdout, Model } from "./domain";
function AssetPanel<K extends Asset>({
  name,
  children,
}: {
  name: K;
  children: (value: Assets[K]) => ReactNode;
}) {
  const result = useAsset(name);
  if (!result.data) return <Status error={result.error} retry={result.retry} />;
  return <>{children(result.data)}</>;
}
function Raw({ name, value }: { name: Asset; value: unknown }) {
  return (
    <details>
      <summary>Inspect data · {name}</summary>
      <p>
        Same-origin browser request{" "}
        <a href={assetUrl(name)} target="_blank" rel="noreferrer">
          {location.origin}
          {assetUrl(name)}
        </a>
      </p>
      <Evidence value={value} />
    </details>
  );
}
function Archives() {
  const [month, setMonth] = useState("all");
  return (
    <AssetPanel name="manifest.json">
      {(value) => (
        <>
          <div className="section-top">
            <div>
              <h2>Source archives</h2>
              <p>
                First-party Binance spot data, January–June 2024. Select a month
                to inspect its three inputs.
              </p>
            </div>
            <label>
              UTC month
              <select value={month} onChange={(e) => setMonth(e.target.value)}>
                <option value="all">All six months</option>
                {Array.from({ length: 6 }, (_, i) => `2024-0${i + 1}`).map(
                  (m) => (
                    <option key={m}>{m}</option>
                  ),
                )}
              </select>
            </label>
          </div>
          <div className="table-scroll">
            <table>
              <caption>18 publisher ZIPs and pinned SHA-256 checksums</caption>
              <thead>
                <tr>
                  <th>Archive / download</th>
                  <th>Month</th>
                  <th>Series</th>
                  <th>Records</th>
                  <th>ZIP size</th>
                  <th>SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {value.files
                  .filter((file) => month === "all" || file.month === month)
                  .map((file) => (
                    <tr key={file.name}>
                      <th scope="row">
                        <a href={file.url} target="_blank" rel="noreferrer">
                          {file.name}
                        </a>
                      </th>
                      <td>{file.month}</td>
                      <td>
                        {file.group === "tape"
                          ? "BTC aggregate trades"
                          : `${file.group} minute bars`}
                      </td>
                      <td>{number(file.rows)}</td>
                      <td>{(file.zip_bytes / 1e6).toFixed(2)} MB</td>
                      <td>
                        <code className="digest">{file.sha256}</code>
                        <a
                          href={`${file.url}.CHECKSUM`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Publisher checksum
                        </a>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <p className="small">
            The acquisition step verifies both the publisher digest and the
            pinned digest before typed conversion to Parquet. Archive lineage
            describes the study inputs.
          </p>
          <Raw name="manifest.json" value={value} />
        </>
      )}
    </AssetPanel>
  );
}
function Preparation() {
  return (
    <AssetPanel name="data_quality.json">
      {(value) => (
        <>
          <h2>Spark preparation and audit</h2>
          <p>
            Typed Parquet scans reduce aggregate trades into minute statistics,
            then combine BTC and ETH bars at UTC half-hour boundaries.
          </p>
          <div className="reduction">
            <div>
              <strong>{number(value.trade_rows)}</strong>
              <span>Aggregate trades</span>
            </div>
            <span aria-hidden="true">→</span>
            <div>
              <strong>{number(value.reconciliation.native_fills)}</strong>
              <span>Underlying fills represented</span>
            </div>
            <span aria-hidden="true">→</span>
            <div>
              <strong>
                {number(value.reconciliation.reconciled_btc_minutes)}
              </strong>
              <span>Reconciled BTC minutes</span>
            </div>
          </div>
          <h3>Every BTC minute reconciled</h3>
          <p>
            The closing price, underlying fill count, quote volume, and
            taker-buy quote volume agreed with the exchange bars.
          </p>
          <dl className="facts">
            <div>
              <dt>BTC unique minutes / invalid rows</dt>
              <dd>
                {number(value.btc_bars.unique_minutes)} /{" "}
                {value.btc_bars.invalid_rows}
              </dd>
            </div>
            <div>
              <dt>ETH unique minutes / invalid rows</dt>
              <dd>
                {number(value.eth_bars.unique_minutes)} /{" "}
                {value.eth_bars.invalid_rows}
              </dd>
            </div>
          </dl>
          <p className="small">
            Both records come from Binance. This audit establishes internal
            consistency on one venue.
          </p>
          <Raw name="data_quality.json" value={value} />
        </>
      )}
    </AssetPanel>
  );
}
function Construction({ at }: { at: string }) {
  const issued = Date.parse(at);
  return (
    <>
      <h2>What was knowable at issue time?</h2>
      <p>
        Features use completed blocks. The target uses the following 30
        one-minute BTC close-to-close log returns.
      </p>
      <ol className="clock">
        <li>
          <strong>{new Date(issued - 1).toISOString().slice(11, 23)}</strong>
          <span>Last completed input minute closes, UTC</span>
        </li>
        <li>
          <strong>{time(issued)} UTC</strong>
          <span>Issue the next half-hour forecast</span>
        </li>
        <li>
          <strong>{time(issued + 1800000)} UTC</strong>
          <span>Outcome becomes measurable</span>
        </li>
      </ol>
      <p className="small">
        The preceding close anchors the first target return. The January–March
        90th percentile defines stress and stays fixed during validation and
        testing.
      </p>
      <AssetPanel name="data_quality.json">
        {(value) => (
          <>
            <div className="split-strip">
              {value.splits.map((split) => (
                <div key={split.split}>
                  <span>
                    {split.split === "train"
                      ? "Training · January–March"
                      : split.split === "validation"
                        ? "Validation · April"
                        : "Test · May–June"}
                  </span>
                  <strong>{number(split.windows)} half-hours</strong>
                  <small>
                    {date(split.first_utc)} {time(split.first_utc)} through{" "}
                    {date(split.last_utc)} {time(split.last_utc)} UTC
                  </small>
                </div>
              ))}
            </div>
            <p>
              The first scored window is January 2 at 00:30 UTC. The first
              minute lacks a preceding close, and a full day of valid past
              returns is required.
            </p>
            <Raw name="data_quality.json" value={value} />
          </>
        )}
      </AssetPanel>
      <AssetPanel name="validation.json">
        {(value) => (
          <>
            <p>
              Training stress threshold{" "}
              <strong>{value.train_stress_threshold.toExponential(6)}</strong>.
              Training contains {number(value.train_events)} events in{" "}
              {number(value.train_windows)} windows.
            </p>
            <Raw name="validation.json" value={value} />
          </>
        )}
      </AssetPanel>
    </>
  );
}
function Published({
  row,
  model,
  report,
}: {
  row: Forecast;
  model: Model;
  report: Holdout;
}) {
  return (
    <>
      <h2>From Spark output to the screen</h2>
      <p>
        The browser requests the exported study artifacts over local HTTP. The
        saved row supplies the forecast score; the published evaluation supplies
        the model’s April cutoff.
      </p>
      <div className="record-key">
        <span>
          Timestamp <strong>{stamp(row.issue_utc)}</strong>
        </span>
        <span>
          Selected field <strong>{model}</strong>
        </span>
        <span>
          Saved score <strong>{row[model]}</strong>
        </span>
      </div>
      <p>
        Cutoff <strong>{report.metrics[model].alert_cutoff}</strong> from{" "}
        <Source name="holdout.json" />. Source result{" "}
        <code>results/forecasts.csv.gz</code> is exported losslessly as numeric
        JSON fields.
      </p>
      <Raw name="forecasts.json" value={row} />
      <p className="small">
        Archive and processing-stage provenance is recorded for the study. The
        displayed timestamp identifies this exact output row. The source fields{" "}
        <code>event</code> and <code>target_rv</code> contain the measured
        future outcome.
      </p>
      <AssetPanel name="archive-boundary-forecast.json">
        {(value) => (
          <section className="boundary">
            <h3>Beyond the archive boundary</h3>
            <p>
              {date(value.issue_utc)} at {time(value.issue_utc)} UTC ·{" "}
              {time(value.issue_utc)}–{time(value.end_utc)}
            </p>
            <div className="record-key">
              <span>
                Score <strong>{scoreText(value.score, value.model)}</strong>
              </span>
              <span>
                Decision{" "}
                <strong>
                  {value.alert ? "Warning issued" : "No warning issued"}
                </strong>
              </span>
              <span>
                Outcome <strong>Unavailable</strong>
              </span>
            </div>
            <p>
              This forecast uses June records. Its target interval falls after
              the selected source archive ends.
            </p>
            <Raw name="archive-boundary-forecast.json" value={value} />
          </section>
        )}
      </AssetPanel>
    </>
  );
}
const benchmarkNames = [
  "scaling/1m-local-4-p24.json",
  "scaling/3m-local-4-p24.json",
  "scaling/6m-local-4-p24.json",
] as const;
function Execution() {
  const one = useAsset(benchmarkNames[0]);
  const three = useAsset(benchmarkNames[1]);
  const six = useAsset(benchmarkNames[2]);
  const requests = [one, three, six];
  const complete = requests.every((r) => r.data);
  const data = requests.flatMap((r) => (r.data ? [r.data] : []));
  return (
    <>
      <h2>Measured Spark execution</h2>
      <p>
        Comparable local[4] runs with 24 shuffle partitions. Each median uses
        three timed scans after one warm-up on the same machine.
      </p>
      {!complete ? (
        requests.map(
          (r, i) =>
            !r.data && <Status key={i} error={r.error} retry={r.retry} />,
        )
      ) : (
        <>
          <div
            className="chart scaling-chart"
            role="img"
            aria-label="Median aggregation seconds for one, three, and six months of trade records"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 15, right: 25, bottom: 20, left: 0 }}
              >
                <CartesianGrid vertical={false} stroke="#e5ebf2" />
                <XAxis
                  dataKey="months"
                  tickFormatter={(v) => `${v} month${v === 1 ? "" : "s"}`}
                />
                <YAxis
                  label={{
                    value: "Seconds",
                    angle: -90,
                    position: "insideLeft",
                  }}
                />
                <Tooltip
                  formatter={(v) => `${Number(v).toFixed(2)} seconds`}
                  labelFormatter={(v) => `${v} months`}
                />
                <Bar
                  dataKey="median_seconds"
                  name="Median aggregation"
                  fill="#2459b3"
                  maxBarSize={85}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="table-scroll">
            <table>
              <caption>Median seconds and raw aggregate-trade input</caption>
              <thead>
                <tr>
                  <th>Months</th>
                  <th>Trade records</th>
                  <th>Median seconds</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {data.map((b, i) => (
                  <tr key={b.months}>
                    <td>{b.months}</td>
                    <td>{number(b.prints)}</td>
                    <td>{b.median_seconds.toFixed(2)}</td>
                    <td>
                      <Source name={benchmarkNames[i]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <details>
        <summary>Checkpoint replay evidence</summary>
        <AssetPanel name="streaming.json">
          {(value) => (
            <>
              <p>
                The archived replay evaluated {number(value.evaluated_prints)}{" "}
                trades across {value.evaluated_minutes} minutes with a{" "}
                {value.watermark_minutes}-minute watermark. It recorded{" "}
                {value.different_integer_windows} differing integer windows,{" "}
                {value.dropped_by_watermark} rows dropped by the watermark, and
                a maximum scaled moment error of{" "}
                {value.max_scaled_moment_error.toExponential(3)}.
              </p>
              <p>
                The final checkpoint restart consumed{" "}
                {value.query_progress_by_start
                  .at(-1)
                  ?.reduce((sum, batch) => sum + batch.input_rows, 0)}{" "}
                new rows.
              </p>
              <Raw name="streaming.json" value={value} />
            </>
          )}
        </AssetPanel>
      </details>
      <details>
        <summary>Independent reproduction evidence</summary>
        <AssetPanel name="reproduction.json">
          {(value) => (
            <>
              <p>
                A separate rebuild matched{" "}
                {number(value.matched_forecast_windows)} forecast windows.
                Maximum absolute score difference was{" "}
                {value.largest_absolute_forecast_score_difference.toExponential(
                  3,
                )}
                .
              </p>
              <Raw name="reproduction.json" value={value} />
            </>
          )}
        </AssetPanel>
      </details>
    </>
  );
}
export default function Pipeline({
  row,
  model,
  report,
}: {
  row: Forecast;
  model: Model;
  report: Holdout;
}) {
  const [stage, setStage] = useState("Published result");
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="context">Evidence from the executed study</p>
          <h1>Follow the data to a decision.</h1>
          <p>
            Inspect the source, the processing checks, and the exact record
            displayed in the replay.
          </p>
        </div>
      </div>
      <div className="pipeline-layout">
        <nav className="stage-nav" aria-label="Pipeline stages">
          {[
            "Source archives",
            "Spark preparation",
            "Forecast construction",
            "Published result",
            "Execution evidence",
          ].map((name, i) => (
            <button
              key={name}
              aria-current={stage === name ? "step" : undefined}
              onClick={() => setStage(name)}
            >
              <span className="stage-number">{i + 1}</span>
              {name}
            </button>
          ))}
        </nav>
        <section className="panel stage-content">
          {stage === "Source archives" && <Archives />}
          {stage === "Spark preparation" && <Preparation />}
          {stage === "Forecast construction" && (
            <Construction at={row.issue_utc} />
          )}{" "}
          {stage === "Published result" && (
            <Published row={row} model={model} report={report} />
          )}{" "}
          {stage === "Execution evidence" && <Execution />}
        </section>
      </div>
    </>
  );
}
