import { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { date, names, scoreText, stamp, time } from "./domain";
import type { Forecast, Model } from "./domain";

export function ScoreHistory({
  rows,
  at,
  model,
  cutoff,
  select,
  guided = false,
  hideCurrent = false,
}: {
  rows: Forecast[];
  at: string;
  model: Model;
  cutoff: number;
  select?: (at: string) => void;
  guided?: boolean;
  hideCurrent?: boolean;
}) {
  const index = rows.findIndex((row) => stamp(row.issue_utc) === stamp(at));
  const issued = Date.parse(at);
  const selected = rows[index];
  const history = useMemo(
    () =>
      rows
        .slice(
          Math.max(0, index - (guided ? 12 : 48)),
          index + (hideCurrent ? 0 : 1),
        )
        .map((row) => ({
          issue_utc: row.issue_utc,
          ts: Date.parse(row.issue_utc),
          score: row[model],
        })),
    [rows, index, model, guided, hideCurrent],
  );
  const currentScore = history.find((point) => point.ts === issued)?.score;
  if (!selected || !history.length)
    return <p>Earlier scores are unavailable for this timestamp.</p>;
  return (
    <>
      <div
        className="chart replay-chart"
        role="img"
        aria-label={
          guided
            ? "Earlier model scores in UTC. The shaded region is the following 30 minutes."
            : "Historical scores through the selected issue time. Select a point or use the previous and next controls below."
        }
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={history}
            margin={{ top: 25, right: 28, bottom: 8, left: 4 }}
            onClick={(state) => {
              if (state.activeLabel !== undefined) {
                const value = Number(state.activeLabel);
                if (history.some((row) => row.ts === value))
                  select?.(stamp(value));
              }
            }}
          >
            <CartesianGrid vertical={false} stroke="#e5ebf2" />
            <XAxis
              dataKey="ts"
              type="number"
              domain={
                guided
                  ? [history[0]?.ts ?? issued - 1800000, issued + 1800000]
                  : ["dataMin", "dataMax"]
              }
              ticks={history
                .filter(
                  (_, i) =>
                    i % Math.max(1, Math.ceil(history.length / 5)) === 0 ||
                    i === history.length - 1,
                )
                .map((row) => row.ts)}
              tickFormatter={time}
              minTickGap={45}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              domain={model === "persistence" ? [0, "auto"] : [0, 1]}
              tickFormatter={(v) =>
                model === "persistence"
                  ? Number(v).toExponential(1)
                  : Number(v).toFixed(1)
              }
              width={model === "persistence" ? 76 : 40}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              labelFormatter={(value) =>
                `${date(Number(value))} ${time(Number(value))} UTC`
              }
              formatter={(value) => [
                scoreText(Number(value), model),
                names[model],
              ]}
            />
            <ReferenceLine
              y={cutoff}
              stroke="#984700"
              strokeDasharray="6 5"
              label={{
                value: `Cutoff ${scoreText(cutoff, model)}`,
                position: "insideTopLeft",
                fill: "#984700",
                fontSize: guided ? 18 : 14,
              }}
            />
            <Line
              dataKey="score"
              type="linear"
              stroke="#2459b3"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
            {guided && (
              <ReferenceArea
                x1={issued}
                x2={issued + 1800000}
                fill="#edf6f4"
                fillOpacity={1}
                label={{
                  value: "Next 30 min",
                  position: "insideTop",
                  fill: "#17675b",
                  fontSize: 18,
                }}
              />
            )}
            {guided && (
              <ReferenceLine
                x={issued}
                stroke="#526477"
                strokeDasharray="4 4"
              />
            )}
            {currentScore !== undefined && (
              <ReferenceDot
                x={Date.parse(selected.issue_utc)}
                y={currentScore}
                r={6}
                fill="#2459b3"
                stroke="white"
                strokeWidth={2}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-footer">
        <span>
          {hideCurrent
            ? "Earlier forecasts through " + time(history.at(-1)!.ts) + " UTC"
            : "Forecasts available by issue time"}
        </span>
        {!guided && (
          <div className="button-row">
            <button
              disabled={index === 0}
              onClick={() => select?.(rows[index - 1].issue_utc)}
            >
              Previous
            </button>
            <button
              disabled={index === rows.length - 1}
              onClick={() => select?.(rows[index + 1].issue_utc)}
            >
              Next
            </button>
          </div>
        )}
      </div>
      <details>
        <summary>View chart data</summary>
        <div className="table-scroll">
          <table>
            <caption>Scores available by issue time, UTC</caption>
            <thead>
              <tr>
                <th>Issued</th>
                <th>Score</th>
                {select && <th>Open forecast</th>}
              </tr>
            </thead>
            <tbody>
              {history.map((row) => (
                <tr key={row.issue_utc}>
                  <td>
                    {date(row.issue_utc)} {time(row.issue_utc)}
                  </td>
                  <td>{scoreText(row.score, model)}</td>
                  {select && (
                    <td>
                      <button onClick={() => select(row.issue_utc)}>
                        Select {time(row.issue_utc)}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
