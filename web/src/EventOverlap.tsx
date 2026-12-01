import { date, eventOverlap, routeHash, time } from "./domain";
import type { DemoStep, Forecast, Holdout } from "./domain";

export function EventOverlap({
  rows,
  report,
  returnTo,
}: {
  rows: Forecast[];
  report: Holdout;
  returnTo?: DemoStep;
}) {
  const groups = eventOverlap(rows, report);
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0);
  return (
    <>
      <figure
        className="overlap-chart"
        aria-label={`Detection overlap across ${total} stress events at the published April cutoffs`}
      >
        {groups.map((group, index) => (
          <div className="overlap-row" key={group.label}>
            <span>{group.label}</span>
            <div
              className={`overlap-track overlap-${index}`}
              aria-hidden="true"
            >
              <div
                style={{
                  width: `${total ? (group.rows.length / total) * 100 : 0}%`,
                }}
              />
            </div>
            {group.rows.length === 1 ? (
              <a
                className="overlap-count"
                aria-label={`Open ${group.label} event, ${date(group.rows[0].issue_utc)} ${time(group.rows[0].issue_utc)} UTC`}
                href={routeHash(
                  "replay",
                  group.rows[0].issue_utc,
                  report.selected_tape,
                  { returnTo },
                )}
              >
                {group.rows.length}
              </a>
            ) : (
              <strong>{group.rows.length}</strong>
            )}
          </div>
        ))}
        <figcaption>
          {total} observed stress events. Each model uses its frozen April
          cutoff.
        </figcaption>
      </figure>
      <details>
        <summary>View event-overlap chart data</summary>
        <div className="table-scroll">
          <table>
            <caption>
              Stress events grouped by the matched models’ warning decisions
            </caption>
            <thead>
              <tr>
                <th>Detected by</th>
                <th>Events</th>
                <th>Inspect single event, UTC</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.label}>
                  <th scope="row">{group.label}</th>
                  <td>{group.rows.length}</td>
                  <td>
                    {group.rows.length === 1 ? (
                      <a
                        href={routeHash(
                          "replay",
                          group.rows[0].issue_utc,
                          report.selected_tape,
                          { returnTo },
                        )}
                      >
                        {date(group.rows[0].issue_utc)}{" "}
                        {time(group.rows[0].issue_utc)}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
