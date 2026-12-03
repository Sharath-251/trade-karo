import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Coins,
  Newspaper,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import TradingViewGoldChart from './TradingViewGoldChart.jsx';
import GoldSRChart from './GoldSRChart.jsx';
import {
  ENTRY_CHECKLIST,
  MANAGE_RISK_RULES,
  PDF_SETUPS,
  TRADING_RULES,
} from '../data/goldPlaybook.js';

const GOLD_SYMBOLS = [
  { tv: 'OANDA:XAUUSD', yahoo: 'XAUUSD', label: 'XAU/USD Spot' },
  { tv: 'COMEX:GC1!', yahoo: 'GC=F', label: 'COMEX GC1!' },
  { tv: 'AMEX:GLD', yahoo: 'GLD', label: 'GLD ETF' },
  { tv: 'AMEX:IAU', yahoo: 'IAU', label: 'IAU ETF' },
];

const TIMEFRAMES = [
  { tf: 'M15', tv: '15', label: '15m (M15)' },
  { tf: 'M30', tv: '30', label: '30m (M30)' },
  { tf: 'H1', tv: '60', label: '1H (H1)' },
];

export default function GoldTradePage() {
  const [selectedSymbol, setSelectedSymbol] = useState(GOLD_SYMBOLS[0]);
  const [selectedTf, setSelectedTf] = useState(TIMEFRAMES[0]); // M15 default to match OANDA:XAUUSD 15m
  const [goldData, setGoldData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [goldNews, setGoldNews] = useState('');
  const [loadingNews, setLoadingNews] = useState(false);
  const [checkedItems, setCheckedItems] = useState({});
  const [chartMode, setChartMode] = useState('tradingview'); // 'tradingview' | 'sr'

  const loadGoldData = async (yahooSym = selectedSymbol.yahoo) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/gold?symbol=${encodeURIComponent(yahooSym)}`);
      if (res.ok) {
        const json = await res.json();
        setGoldData(json);
        setLoading(false);
        return;
      }
    } catch {
      // Static fallback
    }
    try {
      const res = await fetch('/data/gold.json');
      if (res.ok) setGoldData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGoldData(selectedSymbol.yahoo);
  }, [selectedSymbol.yahoo]);

  const loadGoldNews = async () => {
    setLoadingNews(true);
    try {
      const res = await fetch('/api/news?ticker=GLD');
      const json = await res.json();
      setGoldNews(json.output || 'No headlines returned.');
    } catch {
      setGoldNews('Live Gold news requires running `npm run dev` (Vite dev middleware).');
    } finally {
      setLoadingNews(false);
    }
  };

  const spot = goldData?.spot;
  const etf = goldData?.etf;
  const analysis = goldData?.analysis;
  const levels = analysis?.levels;
  const trade = analysis?.trade;

  const spotChange = spot ? spot.price - spot.prevClose : 0;
  const spotPct = spot && spot.prevClose ? (spotChange / spot.prevClose) * 100 : 0;
  const etfChange = etf ? etf.price - etf.prevClose : 0;
  const etfPct = etf && etf.prevClose ? (etfChange / etf.prevClose) * 100 : 0;

  const srBars =
    selectedTf.tf === 'H1'
      ? spot?.h1Bars || spot?.bars
      : selectedTf.tf === 'M15'
      ? spot?.m15Bars || spot?.bars
      : spot?.bars;

  const toggleCheck = (idx) => {
    setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const checkedCount = Object.values(checkedItems).filter(Boolean).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Gold KPI Strip */}
      <section className="grid-kpi">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>{selectedSymbol.label}</span>
            <Coins size={14} color="#fbbf24" />
          </div>
          <div className="kpi-value" style={{ color: '#fbbf24' }}>
            {spot ? `$${spot.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '--'}
          </div>
          <div className="kpi-meta" style={{ color: spotChange >= 0 ? 'var(--emerald)' : 'var(--rose)' }}>
            {spot
              ? spot.bid && spot.ask
                ? `Bid $${spot.bid.toFixed(2)} / Ask $${spot.ask.toFixed(2)}`
                : `${spotChange >= 0 ? '+' : ''}${spotChange.toFixed(2)} (${spotPct >= 0 ? '+' : ''}${spotPct.toFixed(2)}%)`
              : 'Loading...'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Prev H1 High / Low (S/R)</span>
            <Target size={14} color="#f59e0b" />
          </div>
          <div className="kpi-value" style={{ fontSize: '18px' }}>
            {levels ? `$${levels.prevH1High.toFixed(1)} / $${levels.prevH1Low.toFixed(1)}` : '--'}
          </div>
          <div className="kpi-meta">
            {levels ? `Swing R: $${levels.swingHigh.toFixed(1)} | Swing S: $${levels.swingLow.toFixed(1)}` : 'Marking S/R...'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>PDF Playbook Signal</span>
            {analysis?.direction === 'BUY' ? (
              <TrendingUp size={14} color="#10b981" />
            ) : (
              <TrendingDown size={14} color="#f43f5e" />
            )}
          </div>
          <div
            className="kpi-value"
            style={{
              fontSize: '16px',
              color:
                analysis?.direction === 'BUY'
                  ? 'var(--emerald)'
                  : analysis?.direction === 'SELL'
                  ? 'var(--rose)'
                  : 'var(--amber)',
            }}
          >
            {analysis?.setup || 'ANALYZING...'}
          </div>
          <div className="kpi-meta">
            {analysis ? `${analysis.trend} Flow | Clean Range: ${analysis.cleanRangePips}p` : ''}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>SPDR Gold ETF (GLD)</span>
            <ShieldCheck size={14} color="#38bdf8" />
          </div>
          <div className="kpi-value">{etf ? `$${etf.price.toFixed(2)}` : '--'}</div>
          <div className="kpi-meta" style={{ color: etfChange >= 0 ? 'var(--emerald)' : 'var(--rose)' }}>
            {etf
              ? `${etfChange >= 0 ? '+' : ''}${etfChange.toFixed(2)} (${etfPct >= 0 ? '+' : ''}${etfPct.toFixed(2)}%)`
              : 'Loading...'}
          </div>
        </div>
      </section>

      {/* Full-Width Chart with 1-Click Switcher: Live OANDA:XAUUSD vs PDF S/R & Trend Chart */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              {chartMode === 'tradingview'
                ? `TradingView Live Chart (${selectedSymbol.tv} | ${selectedTf.tf})`
                : `PDF Trend & S/R Chart (${selectedSymbol.label} | ${selectedTf.tf})`}
            </h2>
            <p className="card-subtitle">
              {chartMode === 'tradingview'
                ? 'Real OANDA 24h Spot Gold candles (with Pivot S/R & drawing toolbar)'
                : '9-EMA Trend Line, Swing R/S & BUY/SELL arrows, Prev H1 H/L, Entry, SL (Max 25p), TP (Max 40p)'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${chartMode === 'tradingview' ? 'active' : ''}`}
                onClick={() => setChartMode('tradingview')}
              >
                Live OANDA:XAUUSD (TradingView)
              </button>
              <button
                type="button"
                className={`filter-pill ${chartMode === 'sr' ? 'active' : ''}`}
                onClick={() => setChartMode('sr')}
              >
                PDF S/R &amp; Trend Chart
              </button>
            </div>
            <div className="filter-pills">
              {GOLD_SYMBOLS.map((s) => (
                <button
                  key={s.tv}
                  type="button"
                  className={`filter-pill ${selectedSymbol.tv === s.tv ? 'active' : ''}`}
                  onClick={() => setSelectedSymbol(s)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="filter-pills">
              {TIMEFRAMES.map((t) => (
                <button
                  key={t.tf}
                  type="button"
                  className={`filter-pill ${selectedTf.tf === t.tf ? 'active' : ''}`}
                  onClick={() => setSelectedTf(t)}
                >
                  {t.tf}
                </button>
              ))}
            </div>
            <button type="button" className="btn" onClick={() => loadGoldData(selectedSymbol.yahoo)} disabled={loading}>
              <RefreshCw size={13} />
              {loading ? 'Syncing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {chartMode === 'tradingview' ? (
          <TradingViewGoldChart symbol={selectedSymbol.tv} interval={selectedTf.tv} />
        ) : (
          <GoldSRChart bars={srBars} analysis={analysis} timeframeLabel={`${selectedSymbol.label} ${selectedTf.tf}`} />
        )}
      </section>

      {/* Side-by-Side: Your Trade (PDF Playbook) + Marked Previous Highs & Lows (S/R) */}
      <section className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Your Trade (PDF Playbook)</h2>
              <p className="card-subtitle">
                {analysis ? `${analysis.pdfPage} | ${analysis.trend} Session Flow` : 'Evaluating PDF rules...'}
              </p>
            </div>
            <span
              className={`badge ${
                !analysis?.blockers?.length && analysis?.direction === 'BUY'
                  ? 'badge-emerald'
                  : !analysis?.blockers?.length && analysis?.direction === 'SELL'
                  ? 'badge-rose'
                  : 'badge-amber'
              }`}
            >
              {analysis?.blockers?.length
                ? 'NO TRADE'
                : analysis?.direction || 'WAIT'}
            </span>
          </div>

          {analysis && trade ? (
            <>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-elevated)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Matched Setup
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: '15px',
                    fontWeight: 700,
                    color:
                      analysis.direction === 'BUY'
                        ? 'var(--emerald)'
                        : analysis.direction === 'SELL'
                        ? 'var(--rose)'
                        : 'var(--amber)',
                  }}
                >
                  {analysis.setup}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text)' }}>{analysis.reason}</div>
              </div>

              <div className="kv-grid">
                <div className="kv-item">
                  <span className="kv-label">Entry Trigger</span>
                  <span className="kv-val" style={{ color: 'var(--cyan)' }}>
                    ${trade.entry?.toFixed(2) ?? '--'}
                  </span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">Stop Loss (Max 25p)</span>
                  <span className="kv-val" style={{ color: 'var(--rose)' }}>
                    ${trade.sl?.toFixed(2) ?? '--'} ({trade.slPips}p{trade.slCapped ? ' capped' : ''})
                  </span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">BE Trigger (+15p)</span>
                  <span className="kv-val" style={{ color: 'var(--amber)' }}>
                    ${trade.beTrigger ? trade.beTrigger.toFixed(2) : '--'}
                  </span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">TP1 (75-90% @ +28p)</span>
                  <span className="kv-val" style={{ color: 'var(--emerald)' }}>
                    ${trade.tp1 ? trade.tp1.toFixed(2) : '--'}
                  </span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">TP2 (Max 40p)</span>
                  <span className="kv-val" style={{ color: 'var(--emerald)' }}>
                    ${trade.tp2 ? trade.tp2.toFixed(2) : '--'} ({trade.tp2Pips ?? 40}p)
                  </span>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  fontSize: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>H1 Clean Range (&gt;= 40p)</span>
                  <span className="mono" style={{ color: analysis.h1ZoneClear ? 'var(--emerald)' : 'var(--rose)', fontWeight: 700 }}>
                    {analysis.cleanRangePips}p ({analysis.h1ZoneClear ? 'PASS' : 'BLOCK'})
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Motion Candle (&lt; 4th)</span>
                  <span className="mono" style={{ color: analysis.motionOk ? 'var(--emerald)' : 'var(--rose)', fontWeight: 700 }}>
                    #{analysis.motionCount} ({analysis.motionOk ? 'PASS' : 'BLOCK'})
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Wick Retrace (&lt;= 50%)</span>
                  <span className="mono" style={{ color: analysis.wickOk ? 'var(--emerald)' : 'var(--rose)', fontWeight: 700 }}>
                    {analysis.wickRetracePct}% ({analysis.wickOk ? 'PASS' : 'BLOCK'})
                  </span>
                </div>
              </div>

              <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
                <strong>M.Risk:</strong> {analysis.mRisk}
              </p>

              {analysis.buyPlan && analysis.sellPlan && (
                <div className="kv-grid" style={{ paddingTop: '4px' }}>
                  <div className="kv-item" style={{ borderColor: 'rgba(16, 185, 129, 0.35)' }}>
                    <span className="kv-label" style={{ color: 'var(--emerald)' }}>
                      Next BUY Trigger
                    </span>
                    <span className="kv-val" style={{ fontSize: '12px' }}>
                      Entry ${analysis.buyPlan.entry.toFixed(2)} | SL ${analysis.buyPlan.sl.toFixed(2)} ({analysis.buyPlan.slPips}p)
                    </span>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      TP1 ${analysis.buyPlan.tp1.toFixed(2)} | TP2 ${analysis.buyPlan.tp2.toFixed(2)}
                    </span>
                  </div>
                  <div className="kv-item" style={{ borderColor: 'rgba(244, 63, 94, 0.35)' }}>
                    <span className="kv-label" style={{ color: 'var(--rose)' }}>
                      Next SELL Trigger
                    </span>
                    <span className="kv-val" style={{ fontSize: '12px' }}>
                      Entry ${analysis.sellPlan.entry.toFixed(2)} | SL ${analysis.sellPlan.sl.toFixed(2)} ({analysis.sellPlan.slPips}p)
                    </span>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      TP1 ${analysis.sellPlan.tp1.toFixed(2)} | TP2 ${analysis.sellPlan.tp2.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Loading trade setup...</p>
          )}
        </div>
        {/* Marked Previous Highs & Lows (S/R) Table */}
        <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Marked Previous Highs &amp; Lows (S/R)</h2>
            <p className="card-subtitle">Auto-detected from live GC=F H1, M30, and M15 candles</p>
          </div>
          <span className="badge badge-neutral">Gold ($0.10 = 1 pip)</span>
        </div>

        {levels ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Zone</th>
                  <th>Type</th>
                  <th>Price</th>
                  <th>Dist from Spot</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { name: 'H1 Major Resistance', type: 'Resistance', price: levels.h1MajorRes },
                  { name: 'Prev H1 High', type: 'Resistance', price: levels.prevH1High },
                  { name: 'Recent M30 Swing High', type: 'Resistance', price: levels.swingHigh },
                  { name: 'Prev M30 High', type: 'Resistance', price: levels.prevM30High },
                  { name: 'Prev M30 Low', type: 'Support', price: levels.prevM30Low },
                  { name: 'Prev H1 Low', type: 'Support', price: levels.prevH1Low },
                  { name: 'Recent M30 Swing Low', type: 'Support', price: levels.swingLow },
                ].map((row) => {
                  const diffPips = ((row.price - spot.price) / 0.1).toFixed(1);
                  return (
                    <tr key={row.name}>
                      <td>{row.name}</td>
                      <td>
                        <span className={`badge ${row.type === 'Resistance' ? 'badge-rose' : 'badge-emerald'}`}>
                          {row.type}
                        </span>
                      </td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        ${row.price.toFixed(2)}
                      </td>
                      <td className="mono">{Number(diffPips) >= 0 ? `+${diffPips}p` : `${diffPips}p`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>Loading levels...</p>
        )}
        </div>
      </section>

      {/* PDF Playbook Rules: Checklist + Manage Risk + Trading Rules */}
      <section className="grid-3">
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <CheckSquare size={18} color="#10b981" />
              <div>
                <h2 className="card-title">Checklist Before Entry</h2>
                <p className="card-subtitle">PDF Page 22 ({checkedCount}/{ENTRY_CHECKLIST.length} checked)</p>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {ENTRY_CHECKLIST.map((item, idx) => (
              <label
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  fontSize: '12px',
                  color: checkedItems[idx] ? 'var(--emerald)' : 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={!!checkedItems[idx]}
                  onChange={() => toggleCheck(idx)}
                  style={{ marginTop: 2, accentColor: '#10b981' }}
                />
                <span>{item}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <ShieldAlert size={18} color="#f43f5e" />
              <div>
                <h2 className="card-title">Manage Risk (Must Follow)</h2>
                <p className="card-subtitle">PDF Page 23 — Cut losses small</p>
              </div>
            </div>
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px', color: 'var(--text-muted)' }}>
            {MANAGE_RISK_RULES.map((rule, idx) => (
              <li key={idx}>{rule}</li>
            ))}
          </ul>
          <div className="notice-banner" style={{ padding: '10px 12px', fontSize: '11px' }}>
            <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>One bad drawdown trade can kill your entire profit/hardwork. Control emotion.</span>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <Target size={18} color="#fbbf24" />
              <div>
                <h2 className="card-title">Trading Rules &amp; Setups</h2>
                <p className="card-subtitle">PDF Pages 1-21</p>
              </div>
            </div>
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: 'var(--text-muted)' }}>
            {TRADING_RULES.map((rule, idx) => (
              <li key={idx}>{rule}</li>
            ))}
          </ul>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '4px' }}>
            {PDF_SETUPS.map((s) => (
              <span key={s} className="badge badge-neutral" style={{ fontSize: '10.5px' }}>
                {s}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Live Gold News */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <Newspaper size={18} color="#fbbf24" />
            <div>
              <h2 className="card-title">Gold Market Headlines (GLD)</h2>
              <p className="card-subtitle">Runs python trader-news/news.py --tickers GLD --hours 24</p>
            </div>
          </div>
          <button type="button" className="btn btn-primary" disabled={loadingNews} onClick={loadGoldNews}>
            <Play size={13} />
            {loadingNews ? 'Fetching...' : 'Fetch Gold News'}
          </button>
        </div>
        <pre className="terminal-box" style={{ maxHeight: '240px', overflowY: 'auto' }}>
          {goldNews || 'Click "Fetch Gold News" to pull live GLD & Gold headlines from Yahoo Finance.'}
        </pre>
      </section>
    </div>
  );
}
