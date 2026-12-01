import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/source-sans-3/latin-400.css";
import "@fontsource/source-sans-3/latin-600.css";
import "@fontsource/source-sans-3/latin-700.css";
import "./styles.css";
import { demoHash, freshDemo, readRoute, routeHash, stamp } from "./domain";
import type { Model, View } from "./domain";
import { useAsset } from "./data";
import { Status } from "./common";
import Demo from "./Demo";
import Replay from "./Replay";
import Comparison from "./Comparison";
import Pipeline from "./Pipeline";
function App() {
  const [route, setRoute] = useState(() => readRoute(location.hash));
  const [demoSession, setDemoSession] = useState(freshDemo);
  const forecasts = useAsset("forecasts.json");
  const holdout = useAsset("holdout.json");
  const cases = useAsset("case_studies.json");
  const caseStudies = cases.data;
  useEffect(() => {
    const update = () => {
      if (location.hash === "#/demo" || location.hash === "#/demo/")
        setDemoSession(freshDemo());
      setRoute(readRoute(location.hash));
    };
    window.addEventListener("hashchange", update);
    if (!location.hash)
      history.replaceState(
        null,
        "",
        routeHash("replay", route.at, route.model),
      );
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    document.title = `Half-Hour Risk | ${route.view === "demo" ? "Five-minute demo" : route.view === "replay" ? "Forecast replay" : route.view === "comparison" ? "Model comparison" : "Data & pipeline"}`;
  }, [route.view]);
  const navigate = (view: View, at = route.at, model = route.model) => {
    location.hash = routeHash(view, at, model, { returnTo: route.returnTo });
  };
  const restartDemo = () => {
    setDemoSession(freshDemo());
    location.hash = "#/demo";
  };
  const requests = [forecasts, holdout, cases];
  const row = forecasts.data?.find(
    (r) => stamp(r.issue_utc) === stamp(route.at),
  );
  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
          document.getElementById("main")?.scrollIntoView();
        }}
      >
        Skip to content
      </a>
      <header className="app-header">
        <a
          className="brand"
          href={routeHash("replay", route.at, route.model, {
            returnTo: route.returnTo,
          })}
        >
          <span className="brand-mark" aria-hidden="true">
            ∿
          </span>
          Half-Hour Risk
        </a>
        <nav aria-label="Main navigation">
          {(
            [
              ["replay", "Forecast replay"],
              ["comparison", "Model comparison"],
              ["data", "Data & pipeline"],
            ] as const
          ).map(([view, title]) => (
            <a
              key={view}
              href={routeHash(view, route.at, route.model, {
                returnTo: route.returnTo,
              })}
              aria-current={route.view === view ? "page" : undefined}
            >
              {title}
            </a>
          ))}
        </nav>
        <button className="primary start-demo" onClick={restartDemo}>
          Start five-minute demo
        </button>
        <span className="header-detail">
          BTC / USDT <span>30 min</span>
        </span>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className={route.view === "demo" ? "demo-main" : undefined}
      >
        {route.view !== "demo" && route.returnTo && (
          <div className="demo-return">
            <a href={demoHash(route.returnTo)}>Return to five-minute demo</a>
            <span>Continue from the same presentation step</span>
          </div>
        )}
        {!forecasts.data || !holdout.data || !caseStudies ? (
          requests.map(
            (request, i) =>
              !request.data && (
                <Status key={i} error={request.error} retry={request.retry} />
              ),
          )
        ) : (
          <>
            {route.view === "demo" && (
              <Demo
                rows={forecasts.data}
                report={holdout.data}
                cases={caseStudies}
                step={route.demoStep!}
                session={demoSession}
                update={setDemoSession}
                restart={restartDemo}
              />
            )}
            {route.view === "replay" && (
              <Replay
                rows={forecasts.data}
                report={holdout.data}
                cases={caseStudies}
                at={route.at}
                model={route.model}
                select={(at: string, model?: Model) =>
                  navigate("replay", at, model)
                }
              />
            )}{" "}
            {route.view === "comparison" && (
              <Comparison
                rows={forecasts.data}
                report={holdout.data}
                returnTo={route.returnTo}
              />
            )}{" "}
            {route.view === "data" && row && (
              <Pipeline
                key={`${route.at}:${route.stage}`}
                row={row}
                model={route.model}
                report={holdout.data}
                initialStage={route.stage}
              />
            )}
            {route.view === "data" && !row && (
              <section className="panel">
                <h2>Forecast unavailable</h2>
                <p>Select a published half-hour to inspect its provenance.</p>
                <button
                  onClick={() =>
                    navigate("replay", caseStudies.first_alert.issue_utc)
                  }
                >
                  Open May 1 case
                </button>
              </section>
            )}
          </>
        )}
      </main>
      <footer className="app-footer">
        <span>Half-Hour Risk · Binance spot study</span>
        <span>January–June 2024 · All times UTC</span>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
