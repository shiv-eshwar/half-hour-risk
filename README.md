# Half-Hour Risk

**Can the distribution of large, aggressive Bitcoin trades help a risk desk anticipate an unusually volatile half-hour?**

A quantitative finance end-semester project using **243,917,258 Binance BTC/USDT spot aggregate trades**, six months of BTC and ETH minute bars, Apache Spark MLlib and Structured Streaming. At every UTC half-hour boundary, the model scores the next thirty minutes for unusual realized variance. The matched comparison tests whether trade-level information buys a better warning than ordinary bars alone. [Project brief](whatthis.md)

The tape model scored **0.2162 average precision** on May–June, compared with **0.2076** for the same logistic model using bars alone and **0.1772** for volatility persistence. With cutoffs fixed in April, the tape model caught 23 of 83 stress windows and raised 62 false alarms. Bars alone caught 24 and raised 65 false alarms. [Results and uncertainty](report.md)

A separate rebuild from the 18 verified source archives reproduced every held-out alert decision. [Reproduction results](results/reproduction.json)

![Held-out precision–recall comparison](results/precision-recall.png)

## Read the project

| Document | What it answers |
| --- | --- |
| [Team 7 presentation (PowerPoint)](output/presentation/half-hour-risk.pptx) | Sixteen slides with speaker notes, worked forecast cases and Spark performance results |
| [Submission report (PDF)](output/pdf/half-hour-risk.pdf) | Six-page report with the methods, held-out results, literature and distributed execution evidence |
| [Technical report](report.md) | What was measured, which model performed best and how much the tape added |
| [Project brief](whatthis.md) | Business decision, novelty, limits and mapping to all 30 assessment marks |
| [Literature](literature.md) | Closest Bitcoin volatility studies and the research gap |
| [Final datasets](datasets.md) | Exact dates, row counts, fields, download links and publisher checksums |
| [Experiment plan](plan.md) | Frozen train/validation/test periods, label, ablation and alert policy |
| [Architecture](architecture.md) | Spark data flow, event clock and feature equations |
| [Engineering](engineering.md) | Reproduction commands, quality rules, scalability and streaming |
| [Progress](progress.md) | Completed milestones and supporting evidence |
| [Viva walkthrough](viva.md) | Five-minute demonstration and likely examiner questions |

## Run the demonstration

Install a Java 17 JDK, Python 3.11 and uv. From the repository root, run the commands below. The demonstration loads the small published Spark pipeline and re-scores two held-out cases. The full source archives are required only for rebuilding the study. [Full reproduction](engineering.md)

```bash
uv venv --python 3.11
uv pip install -r requirements.txt
scripts/run demo
```


## Score a market-data timestamp

After verifying and converting the source archives with `.venv/bin/python -m risklab.acquire`, run an archived forecast directly from the previous day’s minute bars and the preceding half-hour of BTC trades.

```bash
scripts/run predict --at 2024-05-15T12:30Z
```

The command prints the target interval, score, alert cutoff and decision. Use `scripts/reproduce` to rebuild the full experiment from the pinned inputs, including the benchmarks and tests. [Engineering guide](engineering.md)

from pritam gupta reading this 

## React demonstration UI

The React dashboard replays the published Spark results, compares model warning policies, and exposes the original evidence through local HTTP requests. It includes the May 1 warning, May 15 missed event, and the July 1 forecast whose outcome is unavailable in the selected archive.

Use Node.js 22.18 or newer and Python 3. From the repository root, start the UI with these commands.

```bash
cd web
npm ci
npm run dev
```

Open http://localhost:5173. The data export runs automatically before development and production builds. It uses the committed results and manifest, so the demo works without the large source archives or a running Spark process. Fonts, charts, and exported data are served locally and remain usable with Wi-Fi disabled.

Build and serve the production version from `web/` with these commands. Stop the development server first if it occupies port 5173.

```bash
npm run build
npm run preview
```

Run `npm test` from `web/` to check published scores, model-specific cutoffs, precision–recall ties, the archive-boundary case, and timestamp routing. The five-minute demonstration flows from the May 1 outcome reveal to its record inspector, the May 15 miss, model comparison and the cutoff experiment, then the pipeline and measured Spark execution. Existing Spark and Streamlit entry points are documented above.
