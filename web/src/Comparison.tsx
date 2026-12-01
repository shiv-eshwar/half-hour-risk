import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  colors,
  models,
  names,
  operatingPoint,
  percent,
  precisionRecall,
  scoreText,
} from "./domain";
import type { DemoStep, Forecast, Holdout, Model } from "./domain";
import { EventOverlap } from "./EventOverlap";
import { Source } from "./common";
export default function Comparison({
  rows,
  report,
  returnTo,
}: {
  rows: Forecast[];
  report: Holdout;
  returnTo?: DemoStep;
}) {
  const [model, setModel] = useState<Model>("tape_logistic_0.01");
  const [edited, setEdited] = useState<number | null>(null);
  const [showCurveData, setShowCurveData] = useState(false);
  const official = report.metrics[model];
  const cutoff = edited ?? official.alert_cutoff;
  const point = operatingPoint(rows, model, cutoff);
  const curves = useMemo(
    () =>
      models
        .slice(0, 3)
        .map((m) => ({ model: m, ...precisionRecall(rows, m) })),
    [rows],
  );
  const paired = report.paired_tape_minus_matched_bars;
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="context">May–June 2024 · 2,928 held-out half-hours</p>
          <h1>Did the trade tape help?</h1>
          <p>
            Trade-level features modestly improved ranking. Bars alone caught
            one more event at the published cutoffs.
          </p>
        </div>
      </div>
      <section className="panel">
        <div className="section-top">
          <div>
            <h2>Find stress with fewer false warnings</h2>
            <p>Hover over a curve to examine the precision–recall tradeoff.</p>
          </div>
          <span className="pill">83 stress windows</span>
        </div>
        <div className="comparison-grid">
          <div>
            <div
              className="chart pr-chart"
              role="img"
              aria-label="Precision–recall curves. Circles mark the April alert cutoffs; the diamond marks the exploratory cutoff."
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  margin={{ top: 20, right: 24, bottom: 28, left: 12 }}
                >
                  <CartesianGrid stroke="#e5ebf2" vertical={false} />
                  <XAxis
                    type="number"
                    dataKey="recall"
                    domain={[0, 1]}
                    tickFormatter={percent}
                    label={{
                      value: "Share of stress windows detected",
                      position: "bottom",
                      offset: 10,
                    }}
                  />
                  <YAxis
                    type="number"
                    domain={[0, 1]}
                    tickFormatter={percent}
                    width={60}
                    label={{
                      value: "Share of warnings followed by stress",
                      angle: -90,
                      position: "insideLeft",
                      dx: -5,
                      style: { textAnchor: "middle" },
                    }}
                  />
                  <Tooltip
                    labelFormatter={(value) =>
                      `Recall ${percent(Number(value))}`
                    }
                    formatter={(value) => percent(Number(value))}
                  />
                  <ReferenceLine
                    y={report.metrics[model].prevalence}
                    stroke="#718096"
                    strokeDasharray="3 4"
                  />
                  {curves.map((curve, i) => (
                    <Line
                      key={curve.model}
                      data={curve.points}
                      dataKey="precision"
                      name={names[curve.model]}
                      type="stepBefore"
                      stroke={colors[i]}
                      strokeWidth={2.2}
                      strokeDasharray={i === 2 ? "6 4" : undefined}
                      dot={false}
                      isAnimationActive={false}
                    />
                  ))}
                  {models.slice(0, 3).map((m, i) => (
                    <ReferenceDot
                      key={m}
                      x={report.metrics[m].recall ?? 0}
                      y={report.metrics[m].precision ?? 0}
                      r={5}
                      fill={colors[i]}
                      stroke="white"
                      strokeWidth={2}
                    />
                  ))}
                  {edited !== null && point.precision !== null && (
                    <ReferenceDot
                      x={point.recall ?? 0}
                      y={point.precision}
                      r={8}
                      fill="#172638"
                      stroke="white"
                      shape={({ cx = 0, cy = 0 }) => (
                        <path
                          d={`M ${cx} ${cy - 8} l 8 8 -8 8 -8 -8 Z`}
                          fill="#172638"
                          stroke="white"
                        />
                      )}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="chart-legends">
              {models.slice(0, 3).map((m, i) => (
                <span key={m}>
                  <i style={{ background: colors[i] }} />
                  {names[m]}
                </span>
              ))}
              <span>
                Dashed baseline · {(official.prevalence * 100).toFixed(2)}%
                event prevalence
              </span>
            </div>
          </div>
          <div className="ranking-summary">
            <h3>Average precision</h3>
            {models.slice(0, 3).map((m, i) => (
              <div className="ranking-row" key={m}>
                <span>{names[m]}</span>
                <strong style={{ color: colors[i] }}>
                  {report.metrics[m].average_precision.toFixed(4)}
                </strong>
              </div>
            ))}
            <div className="finding">
              <strong>+{paired.delta_ap.toFixed(5)} AP</strong>
              <p>
                Paired tape gain over bars. The 95% interval is{" "}
                {paired.percentile_95[0].toFixed(6)} to{" "}
                {paired.percentile_95[1].toFixed(5)}.
              </p>
              <p className="small">
                The lower bound is effectively zero. Based on{" "}
                {paired.draws.toLocaleString()} resamples of {paired.blocks} UTC
                days.
              </p>
            </div>
            <Source name="holdout.json">Inspect published evaluation</Source>
          </div>
        </div>
      </section>
      <section className="panel">
        <div className="section-top">
          <div>
            <h2>Move the alert cutoff</h2>
            <p>
              {edited === null
                ? "Published April cutoff · May–June outcomes"
                : "Exploratory cutoff on May–June data"}
            </p>
          </div>
          <label>
            Logistic model
            <select
              value={model}
              onChange={(e) => {
                setModel(e.target.value as Model);
                setEdited(null);
              }}
            >
              {models.slice(0, 2).map((m) => (
                <option key={m} value={m}>
                  {names[m]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="cutoff-control">
          <label htmlFor="cutoff">
            Alert cutoff <strong>{cutoff.toFixed(4)}</strong>
          </label>
          <input
            id="cutoff"
            type="range"
            min="0"
            max="1"
            step="0.001"
            value={cutoff}
            onChange={(e) => setEdited(Number(e.target.value))}
          />
          <button onClick={() => setEdited(null)}>
            Reset to published cutoff
          </button>
        </div>
        <p className="small">
          Published April cutoff {official.alert_cutoff.toFixed(4)}. A warning
          requires score &gt; cutoff. Moving the cutoff changes the operating
          point; AP remains {official.average_precision.toFixed(4)}.
        </p>
        <div className="operating-metrics" aria-live="polite">
          {[
            ["Warnings issued", point.alerts],
            ["Events caught", `${point.tp} / 83`],
            ["Missed events", point.fn],
            ["False alarms", point.fp],
            ["False alarms / day", (point.fp / 61).toFixed(2)],
          ].map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Which stress events did each model catch?</h2>
        <EventOverlap rows={rows} report={report} returnTo={returnTo} />
      </section>
      <section className="panel">
        <h2>Published operating results</h2>
        <p>
          Each model uses its own cutoff, calibrated on April. Logistic models
          share regularization 0.01. Boosted trees share depth 2.
        </p>
        <div className="table-scroll">
          <table>
            <caption>Full held-out comparison at frozen April cutoffs</caption>
            <thead>
              <tr>
                <th>Model</th>
                <th>AP</th>
                <th>Cutoff</th>
                <th>Warnings</th>
                <th>Caught / 83</th>
                <th>False alarms</th>
                <th>Precision</th>
                <th>Recall</th>
                <th>Brier</th>
              </tr>
            </thead>
            <tbody>
              {models.map((m) => {
                const s = report.metrics[m];
                return (
                  <tr key={m}>
                    <th scope="row">{names[m]}</th>
                    <td>{s.average_precision.toFixed(4)}</td>
                    <td>{scoreText(s.alert_cutoff, m)}</td>
                    <td>{s.alerts}</td>
                    <td>{s.tp}</td>
                    <td>{s.fp}</td>
                    <td>{percent(s.precision)}</td>
                    <td>{percent(s.recall)}</td>
                    <td>{s.brier?.toFixed(5) ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <details
          onToggle={(event) => setShowCurveData(event.currentTarget.open)}
        >
          <summary>View precision–recall chart data</summary>
          <p>Precision is evaluated after all tied scores enter the ranking.</p>
          <Source name="forecasts.json" />
          <div className="table-scroll">
            <table>
              <caption>Recall and precision at each distinct score</caption>
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Recall</th>
                  <th>Precision</th>
                </tr>
              </thead>
              <tbody>
                {showCurveData &&
                  curves.flatMap((curve) =>
                    curve.points.map((p, i) => (
                      <tr key={`${curve.model}-${i}`}>
                        <td>{names[curve.model]}</td>
                        <td>{percent(p.recall)}</td>
                        <td>{percent(p.precision)}</td>
                      </tr>
                    )),
                  )}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </>
  );
}
