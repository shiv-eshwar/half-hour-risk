"""Publish only the committed study evidence required by the React demo."""
import csv
import gzip
import json
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "web/public/data"
FILES = [
    "holdout.json", "validation.json", "case_studies.json", "data_quality.json",
    "archive-boundary-forecast.json", "streaming.json", "reproduction.json",
    "scaling/1m-local-4-p24.json", "scaling/3m-local-4-p24.json",
    "scaling/6m-local-4-p24.json",
]


def main():
    DEST.mkdir(parents=True, exist_ok=True)
    with gzip.open(ROOT / "results/forecasts.csv.gz", "rt") as source:
        rows = []
        for row in csv.DictReader(source):
            rows.append({key: value if key == "issue_utc" else
                         int(value) if key == "event" else float(value)
                         for key, value in row.items()})
    (DEST / "forecasts.json").write_text(json.dumps(rows, allow_nan=False), encoding="utf-8")
    for name in FILES:
        target = DEST / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / "results" / name, target)
    shutil.copyfile(ROOT / "sources/manifest.json", DEST / "manifest.json")
    print(f"Exported {len(rows):,} forecast records and {len(FILES) + 1} evidence files.")


if __name__ == "__main__":
    main()
