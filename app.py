import gzip
import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
import plotly.graph_objects as go
import streamlit as st

# -----------------------------------------------------------------------------
# Configuration & Theme Settings (Minimalist / Editorial / Strictly Sharp Edges)
# -----------------------------------------------------------------------------
st.set_page_config(
    page_title="Half-Hour Risk | BTC Spot Volatility Alert System",
    page_icon="■",
    layout="wide",
    initial_sidebar_state="collapsed",
)

# Custom CSS: High-contrast, strictly sharp edges, robust against light/dark browser themes
st.markdown(
    """
<style>
    @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&display=swap');

    /* Global canvas */
    html, body, [class*="css"], .stApp {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        color: #111111 !important;
        background-color: #F8F9FA !important;
    }

    /* Force rectangular borders across all interactive components */
    div, button, input, select, textarea, [data-testid="stMetric"], .stTabs [data-baseweb="tab"], .stDataFrame {
        border-radius: 0px !important;
    }

    /* Remove heavy shadows */
    * {
        box-shadow: none !important;
    }

    /* Header styling */
    .app-header {
        border-bottom: 2px solid #111111;
        padding-bottom: 0.85rem;
        margin-bottom: 1.25rem;
    }
    .app-title {
        font-size: 1.6rem;
        font-weight: 700;
        letter-spacing: -0.02em;
        margin: 0;
        text-transform: uppercase;
        color: #111111 !important;
    }
    .app-subtitle {
        font-size: 0.85rem;
        color: #444444 !important;
        margin-top: 0.2rem;
        font-family: 'JetBrains Mono', monospace;
    }

    /* Top KPI Banners */
    .kpi-container {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 12px;
        margin-bottom: 1.25rem;
    }
    .kpi-box {
        background: #FFFFFF !important;
        border: 1px solid #D1D5DB !important;
        padding: 12px 16px;
    }
    .kpi-label {
        font-size: 0.72rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #6B7280 !important;
        font-family: 'JetBrains Mono', monospace;
        margin-bottom: 4px;
        font-weight: 600;
    }
    .kpi-value {
        font-size: 1.45rem;
        font-weight: 700;
        color: #111111 !important;
        font-family: 'JetBrains Mono', monospace;
    }
    .kpi-sub {
        font-size: 0.74rem;
        color: #4B5563 !important;
        margin-top: 2px;
    }

    /* Section Cards with guaranteed high contrast */
    .section-card {
        background: #FFFFFF !important;
        border: 1px solid #D1D5DB !important;
        padding: 20px;
        margin-bottom: 1.25rem;
        color: #111111 !important;
    }
    .section-card * {
        color: #111111;
    }
    .section-header {
        font-size: 0.88rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 1rem;
        padding-bottom: 0.4rem;
        border-bottom: 1px solid #E5E7EB;
        font-family: 'JetBrains Mono', monospace;
        color: #111111 !important;
    }

    /* Alert Badges */
    .badge-alert {
        background-color: #FDE8E8 !important;
        color: #9B1C1C !important;
        border: 1px solid #F8B4B4 !important;
        padding: 3px 8px;
        font-size: 0.72rem;
        font-weight: 600;
        font-family: 'JetBrains Mono', monospace;
        display: inline-block;
    }
    .badge-calm {
        background-color: #DEF7EC !important;
        color: #03543F !important;
        border: 1px solid #BCF0DA !important;
        padding: 3px 8px;
        font-size: 0.72rem;
        font-weight: 600;
        font-family: 'JetBrains Mono', monospace;
        display: inline-block;
    }
    .badge-muted {
        background-color: #F3F4F6 !important;
        color: #374151 !important;
        border: 1px solid #E5E7EB !important;
        padding: 3px 8px;
        font-size: 0.72rem;
        font-weight: 600;
        font-family: 'JetBrains Mono', monospace;
        display: inline-block;
    }

    /* Tab header buttons */
    .stTabs [data-baseweb="tab-list"] {
        gap: 0px;
        border-bottom: 1px solid #D1D5DB;
        background-color: transparent;
    }
    .stTabs [data-baseweb="tab"] {
        background-color: #F3F4F6;
        border: 1px solid #D1D5DB;
        border-bottom: none;
        padding: 9px 18px;
        font-family: 'JetBrains Mono', monospace;
        font-size: 0.82rem;
        font-weight: 600;
        color: #4B5563 !important;
        margin-right: 4px;
    }
    .stTabs [aria-selected="true"] {
        background-color: #FFFFFF !important;
        color: #111111 !important;
        border-top: 2px solid #111111 !important;
        font-weight: 700;
    }
</style>
""",
    unsafe_allow_html=True,
)

# -----------------------------------------------------------------------------
# Data Loading & Model Parameters
# -----------------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
RESULTS_DIR = BASE_DIR / "results"

# Verified Logistic Regression weights from results/selected-model.zip
COEFFICIENTS = np.array(
    [
        0.22104832,   # log_rv30
        0.21943457,   # log_rv6h
        0.26177701,   # log_rv24h
        81.3658945,   # btc_abs_return
        0.46109223,   # btc_log_quote
        0.64034329,   # btc_log_trades
        -0.41918443,  # btc_imbalance
        0.22605790,   # eth_log_rv30
        27.3027902,   # eth_abs_return
        -0.49397125,  # eth_imbalance
        0.34542650,   # eth_log_quote
        0.29252320,   # btc_eth_corr
        -0.29725911,  # clock_sin
        -0.26160989,  # clock_cos
        -0.20998984,  # weekend
        -0.49458186,  # log_concentration (Tape feature)
        -0.05174689,  # quadratic_imbalance (Tape feature)
        0.57093685,   # imbalance_gap (Tape feature)
    ],
    dtype=float,
)
INTERCEPT = -12.68551304
ALERT_CUTOFF = 0.30116656604104175
STRESS_THRESHOLD = 4.2813633821949743e-05


@st.cache_data
def load_all_data():
    forecast_path = RESULTS_DIR / "forecasts.csv.gz"
    with gzip.open(forecast_path, "rt") as f:
        df = pd.read_csv(f)
    df["datetime"] = pd.to_datetime(df["issue_utc"])
    df["alert_triggered"] = df["tape_logistic_0.01"] > ALERT_CUTOFF
    df["stress_observed"] = df["event"] == 1

    case_studies = json.loads((RESULTS_DIR / "case_studies.json").read_text())
    holdout = json.loads((RESULTS_DIR / "holdout.json").read_text())
    validation = json.loads((RESULTS_DIR / "validation.json").read_text())
    return df, case_studies, holdout, validation


df_forecasts, case_studies, holdout_metrics, validation_data = load_all_data()

# -----------------------------------------------------------------------------
# Header
# -----------------------------------------------------------------------------
st.markdown(
    """
<div class="app-header">
    <div class="app-title">Half-Hour Risk · Market Risk Forecast Engine</div>
    <div class="app-subtitle">Binance BTC/USDT Spot · 243,917,258 Trade Prints · Apache Spark MLlib Evaluation</div>
</div>
""",
    unsafe_allow_html=True,
)

# -----------------------------------------------------------------------------
# Top Metric Banner (Monochrome / Utilitarian)
# -----------------------------------------------------------------------------
tp = holdout_metrics["metrics"]["tape_logistic_0.01"]["tp"]
fp = holdout_metrics["metrics"]["tape_logistic_0.01"]["fp"]
fn = holdout_metrics["metrics"]["tape_logistic_0.01"]["fn"]
ap_tape = holdout_metrics["metrics"]["tape_logistic_0.01"]["average_precision"]
ap_bars = holdout_metrics["metrics"]["bars_logistic_0.01"]["average_precision"]
ap_persist = holdout_metrics["metrics"]["persistence"]["average_precision"]

st.markdown(
    f"""
<div class="kpi-container">
    <div class="kpi-box">
        <div class="kpi-label">Held-Out AP (Tape Model)</div>
        <div class="kpi-value">{ap_tape:.4f}</div>
        <div class="kpi-sub">+4.1% vs Bars ({ap_bars:.4f}) · +22.0% vs Persistence ({ap_persist:.4f})</div>
    </div>
    <div class="kpi-box">
        <div class="kpi-label">Decision Frequency</div>
        <div class="kpi-value">48 / Day</div>
        <div class="kpi-sub">Every :00 and :30 UTC · 2,928 Unseen Test Windows</div>
    </div>
    <div class="kpi-box">
        <div class="kpi-label">Alert Cutoff (Frozen)</div>
        <div class="kpi-value">{ALERT_CUTOFF:.4f}</div>
        <div class="kpi-sub">April Calibrated · 90th Pct Realized Var Gate</div>
    </div>
    <div class="kpi-box">
        <div class="kpi-label">Detection / False Warnings</div>
        <div class="kpi-value">{tp}/{tp+fn} Hits · {fp} Alarms</div>
        <div class="kpi-sub">1.02 False Warnings / Day across 61 Holdout Days</div>
    </div>
</div>
""",
    unsafe_allow_html=True,
)

# -----------------------------------------------------------------------------
# Main Navigation Tabs
# -----------------------------------------------------------------------------
tab_timeline, tab_cases, tab_eval, tab_spark = st.tabs(
    [
        "01 / FORECAST LEDGER & TIMELINE",
        "02 / VIVA CASES & SCENARIO SCORER",
        "03 / BENCHMARK MATRIX & PR CURVE",
        "04 / SYSTEM ARCHITECTURE & DATA AUDIT",
    ]
)

# -----------------------------------------------------------------------------
# TAB 1: Forecast Ledger & Timeline
# -----------------------------------------------------------------------------
with tab_timeline:
    st.markdown('<div class="section-card">', unsafe_allow_html=True)
    st.markdown(
        '<div class="section-header">Interactive Timeline & Prediction Ledger (May 1 – June 30, 2024)</div>',
        unsafe_allow_html=True,
    )

    c1, c2, c3 = st.columns([2, 1, 1])
    with c1:
        date_range = st.date_input(
            "Select UTC Date Interval",
            value=(df_forecasts["datetime"].min().date(), df_forecasts["datetime"].max().date()),
            min_value=df_forecasts["datetime"].min().date(),
            max_value=df_forecasts["datetime"].max().date(),
        )
    with c2:
        filter_status = st.selectbox(
            "Filter Outcome Category",
            [
                "All Windows",
                "Alerts Triggered (TP + FP)",
                "Stress Events Realized (TP + FN)",
                "True Alerts (TP)",
                "Missed Spikes (FN)",
                "False Alarms (FP)",
            ],
        )
    with c3:
        compare_model = st.selectbox(
            "Overlay Model Curve",
            ["tape_logistic_0.01", "bars_logistic_0.01", "persistence"],
            format_func=lambda x: {
                "tape_logistic_0.01": "Tape-Enhanced Logistic (Winner)",
                "bars_logistic_0.01": "Bars-Only Logistic Baseline",
                "persistence": "Volatility Persistence Baseline",
            }[x],
        )

    # Date mask
    if isinstance(date_range, tuple) and len(date_range) == 2:
        start_d, end_d = date_range
        date_mask = (df_forecasts["datetime"].dt.date >= start_d) & (df_forecasts["datetime"].dt.date <= end_d)
    else:
        date_mask = pd.Series(True, index=df_forecasts.index)

    # Filtered dataset
    filtered_df = df_forecasts[date_mask].copy()

    if filter_status == "Alerts Triggered (TP + FP)":
        filtered_df = filtered_df[filtered_df["alert_triggered"]]
    elif filter_status == "Stress Events Realized (TP + FN)":
        filtered_df = filtered_df[filtered_df["stress_observed"]]
    elif filter_status == "True Alerts (TP)":
        filtered_df = filtered_df[filtered_df["alert_triggered"] & filtered_df["stress_observed"]]
    elif filter_status == "Missed Spikes (FN)":
        filtered_df = filtered_df[~filtered_df["alert_triggered"] & filtered_df["stress_observed"]]
    elif filter_status == "False Alarms (FP)":
        filtered_df = filtered_df[filtered_df["alert_triggered"] & ~filtered_df["stress_observed"]]

    # Timeline Plotly Chart (Clean, High Contrast, Institutional)
    base_plot_data = df_forecasts[date_mask]
    fig = go.Figure()

    # 1. Realized Target Variance (Light gray filled area)
    fig.add_trace(
        go.Scatter(
            x=base_plot_data["datetime"],
            y=base_plot_data["target_rv"],
            name="Realized Target Var (30m)",
            line=dict(color="#CBD5E1", width=1),
            fill="tozeroy",
            fillcolor="rgba(226, 232, 240, 0.45)",
            yaxis="y2",
            hoverinfo="x+y",
        )
    )

    # 2. Continuous Model Score Line (Solid black)
    fig.add_trace(
        go.Scatter(
            x=base_plot_data["datetime"],
            y=base_plot_data[compare_model],
            name=f"Score: {compare_model}",
            line=dict(color="#111111", width=1.5),
            hoverinfo="x+y",
        )
    )

    # 3. Dynamic Event Markers based on current Filter
    if filter_status != "All Windows" and len(filtered_df) > 0:
        marker_color = (
            "#9B1C1C"
            if "Alert" in filter_status or "False Alarms" in filter_status
            else "#D97706" if "Missed" in filter_status else "#047857"
        )
        fig.add_trace(
            go.Scatter(
                x=filtered_df["datetime"],
                y=filtered_df[compare_model],
                mode="markers",
                name=f"Filtered: {filter_status} ({len(filtered_df)})",
                marker=dict(size=7, color=marker_color, symbol="square", line=dict(color="#FFFFFF", width=1)),
                hoverinfo="x+y",
            )
        )

    # 4. Red Cutoff Reference Line
    fig.add_hline(
        y=ALERT_CUTOFF,
        line_dash="dash",
        line_color="#9B1C1C",
        line_width=1.5,
        annotation_text="Alert Cutoff (0.3012)",
        annotation_position="top left",
        annotation_font=dict(family="JetBrains Mono", size=10, color="#9B1C1C"),
    )

    fig.update_layout(
        height=380,
        margin=dict(l=45, r=45, t=25, b=30),
        plot_bgcolor="#FFFFFF",
        paper_bgcolor="#FFFFFF",
        font=dict(family="JetBrains Mono", size=11, color="#111111"),
        legend=dict(
            orientation="h",
            yanchor="bottom",
            y=1.02,
            xanchor="right",
            x=1,
            font=dict(size=10),
        ),
        xaxis=dict(
            showgrid=True,
            gridcolor="#F1F5F9",
            linecolor="#CBD5E1",
            zeroline=False,
        ),
        yaxis=dict(
            title="Model Probability [0, 1]",
            range=[0, 1.05],
            showgrid=True,
            gridcolor="#F1F5F9",
            linecolor="#CBD5E1",
            zeroline=False,
        ),
        yaxis2=dict(
            title="Realized Variance",
            overlaying="y",
            side="right",
            showgrid=False,
            zeroline=False,
        ),
    )
    st.plotly_chart(fig, use_container_width=True)

    # Table Controls & Display (FULL 2,928 ROWS AVAILABLE)
    st.markdown(
        f"""
    <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 1rem; margin-bottom: 0.5rem;">
        <span style="font-family: JetBrains Mono; font-size: 0.82rem; font-weight: 700; color: #111111;">
            PREDICTION LEDGER ({len(filtered_df):,} MATCHING WINDOWS)
        </span>
        <span style="font-family: JetBrains Mono; font-size: 0.75rem; color: #6B7280;">
            Scroll table freely to explore all matching records
        </span>
    </div>
    """,
        unsafe_allow_html=True,
    )

    display_df = filtered_df.copy()
    display_df["Alert Status"] = display_df["alert_triggered"].apply(lambda x: "TRIGGERED" if x else "CALM")
    display_df["Realized Event"] = display_df["stress_observed"].apply(lambda x: "STRESS SPIKE" if x else "CALM")

    table_cols = {
        "issue_utc": "Time (UTC)",
        "tape_logistic_0.01": "Tape Risk Score",
        "Alert Status": "Alert Decision",
        "target_rv": "Target Realized Var (30m)",
        "Realized Event": "Actual Outcome",
        "bars_logistic_0.01": "Bars Score",
        "persistence": "Persistence Score",
    }
    st.dataframe(
        display_df[list(table_cols.keys())]
        .rename(columns=table_cols)
        .style.format(
            {
                "Tape Risk Score": "{:.4f}",
                "Bars Score": "{:.4f}",
                "Persistence Score": "{:.6f}",
                "Target Realized Var (30m)": "{:.6e}",
            }
        ),
        use_container_width=True,
        height=420,
    )
    st.markdown("</div>", unsafe_allow_html=True)

# -----------------------------------------------------------------------------
# TAB 2: Viva Cases & Live Interactive Scorer
# -----------------------------------------------------------------------------
with tab_cases:
    st.markdown('<div class="section-card">', unsafe_allow_html=True)
    st.markdown(
        '<div class="section-header">Canonical Viva Defense Scenarios</div>',
        unsafe_allow_html=True,
    )

    col_c1, col_c2 = st.columns(2)
    with col_c1:
        st.markdown(
            """
        <div style="border: 1px solid #D1D5DB; padding: 16px; background: #FFFFFF;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span style="font-weight: 700; font-family: JetBrains Mono; font-size: 0.92rem; color: #111111;">CASE 1 · first_alert</span>
                <span class="badge-alert">TRUE POSITIVE (SUCCESS)</span>
            </div>
            <div style="font-size: 0.8rem; font-family: JetBrains Mono; color: #4B5563; margin-bottom: 10px;">
                2024-05-01 07:30 UTC → 08:00 UTC
            </div>
            <div style="font-size: 0.85rem; line-height: 1.5; color: #111111; margin-bottom: 12px;">
                Model issued risk score <b>0.9790</b> against cutoff <b>0.3012</b>. Extreme 30-min realized variance followed (0.000162 vs threshold 0.000043).
            </div>
            <div style="border-top: 1px solid #E5E7EB; padding-top: 8px; font-size: 0.78rem; font-family: JetBrains Mono; color: #374151;">
                · Prior 30m Realized Var: 0.000227 (Elevated)<br>
                · Trade Concentration log(NQ/V²): 2.64<br>
                · Signed Quadratic Imbalance: -0.51 (Heavy Aggressive Selling)<br>
                · Prior BTC Absolute Return: 2.61%
            </div>
        </div>
        """,
            unsafe_allow_html=True,
        )

    with col_c2:
        st.markdown(
            """
        <div style="border: 1px solid #D1D5DB; padding: 16px; background: #FFFFFF;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span style="font-weight: 700; font-family: JetBrains Mono; font-size: 0.92rem; color: #111111;">CASE 2 · largest_missed_event</span>
                <span class="badge-muted">FALSE NEGATIVE (SHOCK)</span>
            </div>
            <div style="font-size: 0.8rem; font-family: JetBrains Mono; color: #4B5563; margin-bottom: 10px;">
                2024-05-15 12:30 UTC → 13:00 UTC
            </div>
            <div style="font-size: 0.85rem; line-height: 1.5; color: #111111; margin-bottom: 12px;">
                Model issued score <b>0.0339</b> (Cutoff <b>0.3012</b>). A sudden massive spike occurred (0.000370 RV). Illustrates honest limitations: pre-trade signals cannot predict sudden exogenous shocks.
            </div>
            <div style="border-top: 1px solid #E5E7EB; padding-top: 8px; font-size: 0.78rem; font-family: JetBrains Mono; color: #374151;">
                · Prior 30m Realized Var: 0.000019 (Calm regime)<br>
                · Trade Concentration log(NQ/V²): 3.35<br>
                · Signed Quadratic Imbalance: -0.22<br>
                · Prior BTC Absolute Return: 0.31% (Quiet market)
            </div>
        </div>
        """,
            unsafe_allow_html=True,
        )

    st.markdown("</div>", unsafe_allow_html=True)

    # Interactive Scenario Calculator
    st.markdown('<div class="section-card">', unsafe_allow_html=True)
    st.markdown(
        '<div class="section-header">Live Scenario Scorer (Direct Weights Evaluation)</div>',
        unsafe_allow_html=True,
    )
    st.markdown(
        '<div style="font-size: 0.82rem; color: #4B5563; margin-bottom: 1.25rem;">Adjust order-flow and trailing volatility features to observe real-time model probability shift and alert triggering.</div>',
        unsafe_allow_html=True,
    )

    sc1, sc2, sc3 = st.columns(3)
    with sc1:
        s_log_rv30 = st.slider("Trailing 30m Log Realized Var", -14.0, -6.0, -8.39, 0.1)
        s_log_rv6h = st.slider("Trailing 6h Log Realized Var", -14.0, -6.0, -10.40, 0.1)
        s_log_rv24h = st.slider("Trailing 24h Log Realized Var", -14.0, -6.0, -10.33, 0.1)
        s_btc_ret = st.slider("BTC 30m Absolute Return", 0.0, 0.08, 0.026, 0.002)
        s_btc_quote = st.slider("BTC Log Quote Volume", 14.0, 24.0, 19.84, 0.1)
        s_btc_trades = st.slider("BTC Log Trades Count", 8.0, 16.0, 12.22, 0.1)

    with sc2:
        s_btc_imb = st.slider("BTC Signed Volume Imbalance", -1.0, 1.0, -0.21, 0.05)
        s_eth_rv = st.slider("ETH Trailing 30m Log Var", -14.0, -6.0, -8.52, 0.1)
        s_eth_ret = st.slider("ETH 30m Absolute Return", 0.0, 0.08, 0.019, 0.002)
        s_eth_imb = st.slider("ETH Signed Imbalance", -1.0, 1.0, -0.13, 0.05)
        s_eth_quote = st.slider("ETH Log Quote Volume", 14.0, 24.0, 18.87, 0.1)
        s_corr = st.slider("BTC-ETH Return Correlation", -1.0, 1.0, 0.95, 0.02)

    with sc3:
        s_conc = st.slider("Tape Size Concentration log(NQ/V²)", 0.0, 6.0, 2.64, 0.1)
        s_quad_imb = st.slider("Tape Signed Quadratic Imbalance (S/Q)", -1.0, 1.0, -0.51, 0.05)
        s_gap = st.slider("Imbalance Gap |S/Q - Vol Imbalance|", 0.0, 1.0, 0.31, 0.02)
        s_sin = st.slider("UTC Clock Sine", -1.0, 1.0, 0.92, 0.05)
        s_cos = st.slider("UTC Clock Cosine", -1.0, 1.0, -0.38, 0.05)
        s_weekend = st.selectbox("Weekend Flag", [0.0, 1.0], index=0)

    # Compute dot product and sigmoid
    x_input = np.array(
        [
            s_log_rv30,
            s_log_rv6h,
            s_log_rv24h,
            s_btc_ret,
            s_btc_quote,
            s_btc_trades,
            s_btc_imb,
            s_eth_rv,
            s_eth_ret,
            s_eth_imb,
            s_eth_quote,
            s_corr,
            s_sin,
            s_cos,
            s_weekend,
            s_conc,
            s_quad_imb,
            s_gap,
        ],
        dtype=float,
    )
    z = np.dot(x_input, COEFFICIENTS) + INTERCEPT
    live_score = 1.0 / (1.0 + math.exp(-z))
    is_alert = live_score > ALERT_CUTOFF

    # Score indicator banner (High-contrast, bold, unambiguous)
    st.markdown(
        f"""
    <div style="border: 2px solid {'#9B1C1C' if is_alert else '#03543F'}; padding: 18px; background: {'#FDE8E8' if is_alert else '#DEF7EC'}; margin-top: 1.25rem;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
            <div>
                <div style="font-size: 0.75rem; font-family: JetBrains Mono; text-transform: uppercase; color: {'#9B1C1C' if is_alert else '#03543F'}; font-weight: 700;">Computed Risk Score</div>
                <div style="font-size: 2.2rem; font-weight: 700; font-family: JetBrains Mono; color: #111111;">{live_score:.4f}</div>
                <div style="font-size: 0.8rem; font-family: JetBrains Mono; color: #374151;">Alert Cutoff Threshold: {ALERT_CUTOFF:.4f} · Difference: {live_score - ALERT_CUTOFF:+.4f}</div>
            </div>
            <div>
                <span class="{'badge-alert' if is_alert else 'badge-calm'}" style="font-size: 0.9rem; padding: 6px 14px;">
                    {'WARNING TRIGGERED · HIGH VOLATILITY' if is_alert else 'SYSTEM CALM · NORMAL REGIME'}
                </span>
            </div>
        </div>
    </div>
    """,
        unsafe_allow_html=True,
    )
    st.markdown("</div>", unsafe_allow_html=True)

# -----------------------------------------------------------------------------
# TAB 3: Benchmark Matrix & PR Curve
# -----------------------------------------------------------------------------
with tab_eval:
    st.markdown('<div class="section-card">', unsafe_allow_html=True)
    st.markdown(
        '<div class="section-header">Model Ablation & Evaluation Matrix (2,928 Held-Out Decisions)</div>',
        unsafe_allow_html=True,
    )

    models_data = []
    for m_name, m_vals in holdout_metrics["metrics"].items():
        models_data.append(
            {
                "Model Pipeline": m_name,
                "Average Precision (AP)": f"{m_vals['average_precision']:.4f}",
                "Alert Cutoff": f"{m_vals['alert_cutoff']:.4f}",
                "True Positives (TP)": m_vals["tp"],
                "False Positives (FP)": m_vals["fp"],
                "False Negatives (FN)": m_vals["fn"],
                "True Negatives (TN)": m_vals["tn"],
                "Alerts Raised": m_vals["tp"] + m_vals["fp"],
                "FP / Day": f"{(m_vals['fp'] / 61.0):.2f}",
            }
        )
    st.dataframe(pd.DataFrame(models_data), use_container_width=True)

    col_pr1, col_pr2 = st.columns([1, 1])
    with col_pr1:
        st.markdown(
            """
        <div style="background: #F9FAFB; border: 1px solid #E5E7EB; padding: 18px; margin-top: 0.5rem;">
            <div style="font-family: JetBrains Mono; font-weight: 700; font-size: 0.85rem; color: #111111; margin-bottom: 10px; text-transform: uppercase;">
                Key Empirical Findings (May–June 2024):
            </div>
            <div style="font-size: 0.84rem; line-height: 1.6; color: #1F2937;">
                <b>1. Trade Tape Value Addition</b><br>
                The tape-enhanced logistic model achieves <b>0.2162 AP</b>, representing a <b>+4.1% relative gain</b> over matched bars alone (0.2076) and <b>+22.0%</b> over naive volatility persistence (0.1772).<br><br>
                <b>2. False Alarm Trade-off</b><br>
                At the April-calibrated cutoff, the tape model raised 85 warnings (catching 23 of 83 spikes with 62 false alarms). Bars alone caught 24 spikes with 65 false alarms.<br><br>
                <b>3. Uncertainty Bounds</b><br>
                2,000 paired block bootstrap replications over test days produce a 95% confidence interval of [-0.001, +0.021] for the AP difference.
            </div>
        </div>
        """,
            unsafe_allow_html=True,
        )

    with col_pr2:
        pr_image_path = RESULTS_DIR / "precision-recall.png"
        if pr_image_path.exists():
            st.image(str(pr_image_path), caption="Empirical Precision-Recall Curves (May–June 2024 Holdout)", use_container_width=True)

    st.markdown("</div>", unsafe_allow_html=True)

# -----------------------------------------------------------------------------
# TAB 4: System Architecture & Data Audit
# -----------------------------------------------------------------------------
with tab_spark:
    st.markdown('<div class="section-card">', unsafe_allow_html=True)
    st.markdown(
        '<div class="section-header">System Architecture & Spark Data Reduction Flowchart</div>',
        unsafe_allow_html=True,
    )

    # Render Architecture Graphviz Vector Diagram
    arch_dot = """
    digraph G {
        rankdir=TB;
        graph [bgcolor="#FFFFFF", fontname="Helvetica", pad="0.2", nodesep="0.3", ranksep="0.4"];
        node [shape=box, style="filled,solid", fillcolor="#F8FAFC", color="#94A3B8", fontname="Helvetica", fontsize=9, margin="0.18,0.1"];
        edge [color="#64748B", arrowsize=0.7, fontname="Helvetica", fontsize=8];

        A [label="18 Binance Raw Archive ZIPs\\n(243.9M BTC Trades + BTC/ETH 1m Klines)", fillcolor="#EFF6FF", color="#3B82F6"];
        B [label="SHA-256 Digest Verification\\n& Stream CSV into Typed Parquet", fillcolor="#F1F5F9"];
        M [label="Spark Associative Pre-Combiner\\n(Map trades to moments before shuffle)", fillcolor="#FEF3C7", color="#F59E0B"];
        R [label="Reconciliation Engine\\n(Verify 100% agreement on all 262,080 minutes)", fillcolor="#DCFCE7", color="#10B981"];
        D [label="Dense Time Calendar & Multi-Horizon Windows\\n(30m Realized Var, 6h/24h Context, 18 Features)", fillcolor="#F1F5F9"];
        T [label="Chronological Spark MLlib Pipelines\\n(Jan-Mar Train, April Calibration, May-Jun Test)", fillcolor="#FEE2E2", color="#EF4444"];
        S [label="Output Decisions Ledger (48 / Day)\\n(2,928 Unseen Held-out Forecasts)", fillcolor="#F8FAFC", color="#0F172A"];

        A -> B [label=" Verified Raw Bytes"];
        B -> M [label=" Partitioned Parquet"];
        M -> R [label=" Minute Aggregates"];
        R -> D [label=" Reconciled Minutes"];
        D -> T [label=" Feature Matrix"];
        T -> S [label=" Holdout Warnings"];
    }
    """
    st.graphviz_chart(arch_dot, use_container_width=True)

    col_a1, col_a2 = st.columns(2)
    with col_a1:
        st.markdown(
            """
        <div style="background: #F9FAFB; border: 1px solid #E5E7EB; padding: 18px;">
            <div style="font-family: JetBrains Mono; font-weight: 700; font-size: 0.85rem; color: #111111; margin-bottom: 8px; text-transform: uppercase;">
                Binance Source Inventory & Quality Audit:
            </div>
            <div style="font-size: 0.84rem; line-height: 1.6; color: #1F2937;">
                · <b>Raw Tape Volume</b>: 243,917,258 aggregate trades (311,557,031 underlying fills).<br>
                · <b>Storage Scale</b>: 3.27 GB compressed ZIPs → ~20.3 GB uncompressed CSVs.<br>
                · <b>Integrity Guarantee</b>: Verified against publisher SHA-256 digests; 0 missing aggregate IDs across 6 continuous months.<br>
                · <b>Minute Reconciliation</b>: Reconstructed tape matches official Binance candle prices, trade counts, and quote volumes on all 262,080 minutes.
            </div>
        </div>
        """,
            unsafe_allow_html=True,
        )
    with col_a2:
        st.markdown(
            """
        <div style="background: #F9FAFB; border: 1px solid #E5E7EB; padding: 18px;">
            <div style="font-family: JetBrains Mono; font-weight: 700; font-size: 0.85rem; color: #111111; margin-bottom: 8px; text-transform: uppercase;">
                Apache Spark Scalability & Streaming Replay:
            </div>
            <div style="font-size: 0.84rem; line-height: 1.6; color: #1F2937;">
                · <b>Batch Aggregation</b>: Median 43.44 seconds on 4 local worker cores after warm-up across 244M prints.<br>
                · <b>Pre-Shuffle Combiner</b>: Associative moment accumulator reduces prints locally before network shuffle.<br>
                · <b>Structured Streaming</b>: 2-minute event-time watermark handles delayed deliveries with state checkpoints.<br>
                · <b>Decision Compression</b>: Large-scale data reduction from 244M prints to exactly 48 decisions per day.
            </div>
        </div>
        """,
            unsafe_allow_html=True,
        )

    st.markdown("</div>", unsafe_allow_html=True)
