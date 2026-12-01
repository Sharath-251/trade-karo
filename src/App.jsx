import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Coins,
  DollarSign,
  FileText,
  Layers,
  Newspaper,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import TimeMachineChart from './components/TimeMachineChart.jsx';
import GoldTradePage from './components/GoldTradePage.jsx';
import TriggeredTradeChart from './components/TriggeredTradeChart.jsx';
import { ALL_SKILLS, PIPELINE_STEPS, SETUP_LABELS } from './data/skills.js';

const TABS = [
  { id: 'overview', label: 'Pipeline & Trade Plan', icon: Layers },
  { id: 'gold', label: 'Gold Trade', icon: Coins },
  { id: 'scanner', label: 'Chart Scanner', icon: TrendingUp },
  { id: 'timemachine', label: 'Time Machine', icon: Activity },
  { id: 'live', label: 'Live Tools', icon: Terminal },
  { id: 'skills', label: 'The 11 Skills', icon: FileText },
];

const PAGE_SIZE = 25;
const QUICK_STOCKS = ['NVDA', 'AAPL', 'TSLA', 'AMD', 'MSFT', 'META', 'AMZN', 'COIN'];

async function fetchJsonWithFallback(apiPath, staticPath) {
  try {
    const res = await fetch(apiPath);
    if (res.ok) return await res.json();
  } catch {
    // Fallback to static snapshot in dist/preview
  }
  const res = await fetch(staticPath);
  if (!res.ok) return null;
  return await res.json();
}

export default function App() {
  const [activeTab, setActiveTab] = useState(() => {
    const hash = window.location.hash.replace('#', '');
    return TABS.some((t) => t.id === hash) ? hash : 'overview';
  });

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace('#', '');
      if (TABS.some((t) => t.id === hash)) setActiveTab(hash);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const selectTab = (id) => {
    setActiveTab(id);
    window.history.replaceState(null, '', `#${id}`);
  };
  const [data, setData] = useState({
    watchlist: null,
    entry: null,
    plan: null,
    timemachine: null,
    orders: null,
    alerts: null,
    config: null,
  });
  const [loading, setLoading] = useState(true);

  // Scanner state
  const [search, setSearch] = useState('');
  const [setupFilter, setSetupFilter] = useState('all');
  const [sortBy, setSortBy] = useState('dollarVolume');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);

  // Live tools state
  const [clockOut, setClockOut] = useState('');
  const [newsTicker, setNewsTicker] = useState('TSLA');
  const [newsOut, setNewsOut] = useState('');
  const [pelosiOut, setPelosiOut] = useState('');
  const [runningTool, setRunningTool] = useState('');

  // Dynamic stock pipeline state
  const [tickerInput, setTickerInput] = useState('NVDA');
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [pipelineError, setPipelineError] = useState('');
  const [pipelineLogs, setPipelineLogs] = useState('');
  const [showLogs, setShowLogs] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const apiRes = await fetch('/api/trader-data');
      if (apiRes.ok) {
        const json = await apiRes.json();
        setData(json);
        setLoading(false);
        return;
      }
    } catch {
      // Static mode fallback below
    }

    const [watchlist, entry, plan, timemachine, orders, alerts, config] = await Promise.all([
      fetchJsonWithFallback('/api/trader-data', '/data/watchlist.json'),
      fetchJsonWithFallback('/api/trader-data', '/data/entry.json'),
      fetchJsonWithFallback('/api/trader-data', '/data/plan.json'),
      fetchJsonWithFallback('/api/trader-data', '/data/timemachine.json'),
      fetchJsonWithFallback('/api/trader-data', '/data/orders.json'),
      fetchJsonWithFallback('/api/trader-data', '/data/alerts.json'),
      fetchJsonWithFallback('/api/trader-data', '/data/config.json'),
    ]);

    setData({ watchlist, entry, plan, timemachine, orders, alerts, config });
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const hits = data.watchlist?.hits || [];

  const setupCounts = useMemo(() => {
    const counts = { all: hits.length };
    for (const h of hits) {
      for (const s of h.setups || []) {
        counts[s] = (counts[s] || 0) + 1;
      }
    }
    return counts;
  }, [hits]);

  const filteredHits = useMemo(() => {
    const q = search.trim().toUpperCase();
    const list = hits.filter((h) => {
      if (setupFilter !== 'all' && !(h.setups || []).includes(setupFilter)) return false;
      if (q && !h.symbol.toUpperCase().includes(q)) return false;
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'symbol') return a.symbol.localeCompare(b.symbol) * dir;
      if (sortBy === 'price') return (a.price - b.price) * dir;
      if (sortBy === 'rsi') return (a.rsi - b.rsi) * dir;
      if (sortBy === 'volume') return (a.volume - b.volume) * dir;
      const dvA = a.price * a.volume;
      const dvB = b.price * b.volume;
      return (dvA - dvB) * dir;
    });

    return sorted;
  }, [hits, search, setupFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredHits.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageHits = filteredHits.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'symbol' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const runLiveEndpoint = async (key, endpoint) => {
    setRunningTool(key);
    try {
      const res = await fetch(endpoint);
      const json = await res.json();
      const text = json.output || 'No output returned.';
      if (key === 'clock') setClockOut(text);
      if (key === 'news') setNewsOut(text);
      if (key === 'pelosi') setPelosiOut(text);
    } catch {
      const msg = 'Live Python endpoints require running `npm run dev` (Vite dev middleware).';
      if (key === 'clock') setClockOut(msg);
      if (key === 'news') setNewsOut(msg);
      if (key === 'pelosi') setPelosiOut(msg);
    } finally {
      setRunningTool('');
    }
  };

  const runPipelineForStock = async (sym) => {
    const clean = (sym || tickerInput || 'TSLA').trim().toUpperCase().replace(/[^A-Z0-9.-]/g, '');
    if (!clean) return;
    setTickerInput(clean);
    setRunningPipeline(true);
    setPipelineError('');
    try {
      const res = await fetch(`/api/pipeline?symbol=${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setPipelineError(json.error || `Failed to run pipeline for ${clean}`);
        return;
      }
      setData((prev) => ({
        ...prev,
        entry: json.entry ?? prev.entry,
        plan: json.plan ?? prev.plan,
        timemachine: json.timemachine ?? prev.timemachine,
        orders: json.orders ?? prev.orders,
        alerts: json.alerts ?? prev.alerts,
        config: json.config ?? prev.config,
      }));
      setPipelineLogs(json.logs || '');
      setNewsTicker(clean);
    } catch {
      setPipelineError('Live stock switching requires running `npm run dev` (Vite dev middleware).');
    } finally {
      setRunningPipeline(false);
    }
  };

  const { entry, plan, timemachine, orders, alerts, config, watchlist } = data;
  const order = orders?.orders?.[0];
  const mc = timemachine?.mc;
  const hist = timemachine?.history;

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-icon">
              <TrendingUp size={20} strokeWidth={2.5} />
            </div>
            <div>
              <h1 className="brand-title">Day Trader Skill</h1>
              <p className="brand-sub">11-Skill Python Pipeline &amp; Trade Terminal</p>
            </div>
          </div>

          <div className="topbar-actions">
            <span className="status-pill paper">
              <ShieldCheck size={14} />
              {config?.paper !== false ? 'PAPER MODE (Alpaca)' : 'LIVE ACCOUNT'}
            </span>
            <span className="status-pill live-dot">
              {watchlist ? `${watchlist.universe?.toLocaleString()} Universe` : 'Loading...'}
            </span>
            <button type="button" className="btn" onClick={loadAll} disabled={loading}>
              <RefreshCw size={14} />
              {loading ? 'Refreshing...' : 'Refresh Data'}
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="nav-tabs-wrap" aria-label="Primary navigation">
          <div className="nav-tabs">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const count =
                tab.id === 'scanner' && hits.length
                  ? hits.length
                  : tab.id === 'skills'
                  ? ALL_SKILLS.length
                  : null;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => selectTab(tab.id)}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                  {count !== null && <span className="tab-count">{count}</span>}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="main-content">
        {/* Safety Disclaimer Banner */}
        <div className="notice-banner">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Not financial advice.</strong> Paper trading is the default (<code>&quot;paper&quot;: true</code>). No trade
            goes through until <code>trader-risk</code> passes the order and you explicitly say <strong>yes</strong>.
          </div>
        </div>

        {/* TAB 1: OVERVIEW & TRADE PLAN */}
        {activeTab === 'overview' && (
          <>
            {/* Stock Selector & Live Pipeline Runner */}
            <section className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <Search size={18} color="#10b981" />
                  <div>
                    <h2 className="card-title">Select Stock to Trade ({entry?.symbol || 'TSLA'})</h2>
                    <p className="card-subtitle">
                      Pick any US stock to run entry, exit, Time Machine, budget sizing, risk check, and alerts live
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runPipelineForStock(tickerInput);
                  }}
                  style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}
                >
                  <input
                    type="text"
                    className="search-input"
                    style={{ minWidth: 130, width: 150 }}
                    value={tickerInput}
                    onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
                    placeholder="Enter ticker (e.g. NVDA)"
                  />
                  <button type="submit" className="btn btn-primary" disabled={runningPipeline}>
                    <Play size={13} />
                    {runningPipeline ? 'Running Pipeline...' : 'Run Pipeline'}
                  </button>
                  {pipelineLogs && (
                    <button type="button" className="btn" onClick={() => setShowLogs((v) => !v)}>
                      {showLogs ? 'Hide Logs' : 'View Logs'}
                    </button>
                  )}
                </form>
              </div>

              <div className="filter-pills">
                {QUICK_STOCKS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    disabled={runningPipeline}
                    className={`filter-pill ${entry?.symbol === sym ? 'active' : ''}`}
                    onClick={() => runPipelineForStock(sym)}
                  >
                    {sym}
                  </button>
                ))}
              </div>

              {pipelineError && (
                <p style={{ margin: 0, color: 'var(--rose)', fontSize: '12px' }}>{pipelineError}</p>
              )}

              {showLogs && pipelineLogs && (
                <pre className="terminal-box" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                  {pipelineLogs}
                </pre>
              )}
            </section>

            {/* KPI Strip */}
            <section className="grid-kpi">
              <div className="kpi-card">
                <div className="kpi-label">
                  <span>Active Setup</span>
                  <span className="badge badge-emerald">{entry?.status?.toUpperCase() || 'NONE'}</span>
                </div>
                <div className="kpi-value">{entry?.symbol || '--'}</div>
                <div className="kpi-meta">
                  {entry ? `${entry.setup.toUpperCase()} @ $${entry.price.toFixed(2)} (${entry.time})` : 'No entry'}
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">
                  <span>Position Size</span>
                  <DollarSign size={14} color="#94a3b8" />
                </div>
                <div className="kpi-value">{order ? `${order.qty} sh` : '--'}</div>
                <div className="kpi-meta">
                  {order && plan
                    ? `$${(Number(order.qty) * plan.entry).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })} notional`
                    : 'No order sized'}
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">
                  <span>Max Loss at Stop</span>
                  <ShieldCheck size={14} color="#f43f5e" />
                </div>
                <div className="kpi-value" style={{ color: 'var(--rose)' }}>
                  {order?.plan ? `$${order.plan.max_loss.toFixed(2)}` : '--'}
                </div>
                <div className="kpi-meta">
                  Limit: ${config?.max_loss_per_trade_usd ?? 50} / trade (1R = {plan?.reward_risk?.toFixed(1) ?? '1.0'})
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">
                  <span>Daily Scanner Hits</span>
                  <TrendingUp size={14} color="#38bdf8" />
                </div>
                <div className="kpi-value">{hits.length || '--'}</div>
                <div className="kpi-meta">
                  {watchlist ? `${watchlist.scanned.toLocaleString()} liquid stocks (${watchlist.as_of})` : 'Not scanned'}
                </div>
              </div>
            </section>

            {/* Pipeline Flow */}
            <section className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <Layers size={18} color="#10b981" />
                  <div>
                    <h2 className="card-title">End-to-End Trade Pipeline</h2>
                    <p className="card-subtitle">Each skill writes to trader/ and feeds the next step</p>
                  </div>
                </div>
                <span className="badge badge-emerald">
                  <CheckCircle2 size={12} /> 8-Stage Flow Active
                </span>
              </div>
              <div className="pipeline-strip">
                {PIPELINE_STEPS.map((step, i) => (
                  <div key={step.id} className="pipeline-step">
                    <div className={`pipeline-node ${step.done ? 'done' : ''}`}>
                      <span className="pipeline-node-cmd">{step.cmd}</span>
                      <span className="pipeline-node-label">{step.role}</span>
                    </div>
                    {i < PIPELINE_STEPS.length - 1 && <ArrowRight size={15} className="pipeline-arrow" />}
                  </div>
                ))}
              </div>
            </section>

            {/* Trade Plan + Bracket Order */}
            <section className="grid-2">
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Entry &amp; Exit Plan ({plan?.symbol || 'TSLA'})</h2>
                    <p className="card-subtitle">
                      {plan ? `${plan.date} | ${plan.interval} bars | Flat by ${plan.flat_by} ET` : 'No plan loaded'}
                    </p>
                  </div>
                  <span className="badge badge-cyan">{plan?.setup?.toUpperCase() || 'ORB'}</span>
                </div>

                {plan && entry ? (
                  <div className="kv-grid">
                    <div className="kv-item">
                      <span className="kv-label">Entry Trigger</span>
                      <span className="kv-val" style={{ color: 'var(--cyan)' }}>
                        ${plan.entry.toFixed(2)} ({plan.entry_time})
                      </span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">Opening Range (15m)</span>
                      <span className="kv-val">
                        ${plan.opening_range.low.toFixed(2)} - ${plan.opening_range.high.toFixed(2)}
                      </span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">Stop Loss ({plan.stop_rule})</span>
                      <span className="kv-val" style={{ color: 'var(--rose)' }}>
                        ${plan.stop.toFixed(2)}
                      </span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">Take Profit ({plan.target_r}R)</span>
                      <span className="kv-val" style={{ color: 'var(--emerald)' }}>
                        ${plan.target.toFixed(2)}
                      </span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">Risk per Share</span>
                      <span className="kv-val">${plan.risk_per_share.toFixed(2)}</span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">Trigger Reason</span>
                      <span className="kv-val" style={{ fontSize: '12px' }}>
                        {entry.reason}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p style={{ color: 'var(--text-muted)', margin: 0 }}>Run entry.py and exit.py to populate plan.</p>
                )}
              </div>

              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Proposed Bracket Order &amp; Risk Limits</h2>
                    <p className="card-subtitle">
                      {orders?.source || 'trader/orders.json'} | Broker: {config?.broker || 'alpaca'}
                    </p>
                  </div>
                  <span className="badge badge-amber">{orders?.status?.toUpperCase() || 'PROPOSED'}</span>
                </div>

                {order ? (
                  <>
                    <div className="kv-grid">
                      <div className="kv-item">
                        <span className="kv-label">Action</span>
                        <span className="kv-val">
                          {order.side.toUpperCase()} {order.qty} {order.symbol} ({order.type}, {order.time_in_force})
                        </span>
                      </div>
                      <div className="kv-item">
                        <span className="kv-label">Order Class</span>
                        <span className="kv-val">
                          {order.order_class.toUpperCase()} (TP ${order.take_profit_limit_price} / SL $
                          {order.stop_loss_stop_price})
                        </span>
                      </div>
                      <div className="kv-item">
                        <span className="kv-label">Account Budget</span>
                        <span className="kv-val">
                          ${config?.budget?.toLocaleString() ?? '5,000'} ({config?.cash_buffer_pct ?? 10}% cash buffer)
                        </span>
                      </div>
                      <div className="kv-item">
                        <span className="kv-label">Trading Window</span>
                        <span className="kv-val">
                          {config?.no_entries_before || '09:45'} - {config?.no_entries_after || '15:30'} ET
                        </span>
                      </div>
                    </div>
                    <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>{order.why}</p>
                  </>
                ) : (
                  <p style={{ color: 'var(--text-muted)', margin: 0 }}>No proposed orders found.</p>
                )}
              </div>
            </section>

            {/* Alerts */}
            <section className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <Bell size={18} color="#f59e0b" />
                  <div>
                    <h2 className="card-title">Active Price &amp; Session Alerts</h2>
                    <p className="card-subtitle">From trader/alerts.json (stop, target, and flat-by-close)</p>
                  </div>
                </div>
                <span className="badge badge-neutral">{alerts?.rules?.length || 0} rules</span>
              </div>

              {alerts?.rules?.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Symbol</th>
                        <th>Type</th>
                        <th>Trigger</th>
                        <th>Date</th>
                        <th>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {alerts.rules.map((r) => (
                        <tr key={r.id}>
                          <td className="mono">{r.id}</td>
                          <td className="mono" style={{ fontWeight: 700 }}>
                            {r.symbol || '--'}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                r.type === 'stop'
                                  ? 'badge-rose'
                                  : r.type === 'target'
                                  ? 'badge-emerald'
                                  : 'badge-amber'
                              }`}
                            >
                              {r.type}
                            </span>
                          </td>
                          <td className="mono">{r.price ? `$${r.price.toFixed(2)}` : `${r.at} ET`}</td>
                          <td className="mono">{r.date || '--'}</td>
                          <td style={{ color: 'var(--text-muted)' }}>{r.note || r.label}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ color: 'var(--text-muted)', margin: 0 }}>No alerts configured.</p>
              )}
            </section>

            {/* Triggered Trade Chart */}
            <section className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <TrendingUp size={18} color="#38bdf8" />
                  <div>
                    <h2 className="card-title">
                      Triggered Trade Chart ({entry?.symbol || plan?.symbol || 'TSLA'})
                    </h2>
                    <p className="card-subtitle">
                      {entry
                        ? `${entry.status?.toUpperCase()} ${entry.setup?.toUpperCase()} @ $${entry.price?.toFixed(2)} (${entry.time}) | Stop $${plan?.stop?.toFixed(2)} | Target $${plan?.target?.toFixed(2)}`
                        : 'Intraday candlesticks with Opening Range, Entry, Stop, and Target'}
                    </p>
                  </div>
                </div>
                <span className="badge badge-emerald">{entry?.status?.toUpperCase() || 'TRIGGERED'}</span>
              </div>
              <TriggeredTradeChart entry={entry} plan={plan} />
            </section>
          </>
        )}

        {/* TAB: GOLD TRADE ONLY */}
        {activeTab === 'gold' && <GoldTradePage config={config} />}

        {/* TAB 2: CHART SCANNER */}
        {activeTab === 'scanner' && (
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Daily Chart Scanner Watchlist</h2>
                <p className="card-subtitle">
                  {watchlist
                    ? `As of ${watchlist.as_of} | ${watchlist.scanned.toLocaleString()} liquid stocks scanned ($${watchlist.filters?.min_price}+, ${(watchlist.filters?.min_volume || 1000000).toLocaleString()}+ vol) | ${hits.length} matches`
                    : 'Loading watchlist...'}
                </p>
              </div>
              <span className="badge badge-cyan">{filteredHits.length} showing</span>
            </div>

            <div className="controls-row">
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <Search
                  size={15}
                  color="#64748b"
                  style={{ position: 'absolute', left: 11, pointerEvents: 'none' }}
                />
                <input
                  type="text"
                  className="search-input"
                  style={{ paddingLeft: 34 }}
                  placeholder="Filter by ticker (e.g. TSLA, NVDA)..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="filter-pills">
                <button
                  type="button"
                  className={`filter-pill ${setupFilter === 'all' ? 'active' : ''}`}
                  onClick={() => {
                    setSetupFilter('all');
                    setPage(1);
                  }}
                >
                  All ({setupCounts.all || 0})
                </button>
                {Object.entries(SETUP_LABELS).map(([key, meta]) => (
                  <button
                    key={key}
                    type="button"
                    className={`filter-pill ${setupFilter === key ? 'active' : ''}`}
                    onClick={() => {
                      setSetupFilter(key);
                      setPage(1);
                    }}
                  >
                    {meta.label} ({setupCounts[key] || 0})
                  </button>
                ))}
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className="sortable" onClick={() => toggleSort('symbol')}>
                      Symbol {sortBy === 'symbol' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="sortable" onClick={() => toggleSort('price')}>
                      Close Price {sortBy === 'price' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="sortable" onClick={() => toggleSort('rsi')}>
                      RSI (14) {sortBy === 'rsi' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="sortable" onClick={() => toggleSort('volume')}>
                      Volume {sortBy === 'volume' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="sortable" onClick={() => toggleSort('dollarVolume')}>
                      Dollar Vol {sortBy === 'dollarVolume' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th>Matched Setups</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pageHits.map((h) => (
                    <tr key={h.symbol}>
                      <td className="mono" style={{ fontWeight: 700, color: 'var(--cyan)' }}>
                        {h.symbol}
                      </td>
                      <td className="mono">${h.price.toFixed(2)}</td>
                      <td
                        className="mono"
                        style={{
                          color: h.rsi < 30 ? 'var(--rose)' : h.rsi > 70 ? 'var(--emerald)' : 'var(--text)',
                        }}
                      >
                        {h.rsi.toFixed(1)}
                      </td>
                      <td className="mono">{h.volume.toLocaleString()}</td>
                      <td className="mono">${((h.price * h.volume) / 1e6).toFixed(1)}M</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {(h.setups || []).map((s) => {
                            const meta = SETUP_LABELS[s] || { label: s, color: 'badge-neutral' };
                            return (
                              <span key={s} className={`badge ${meta.color}`}>
                                {meta.label}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '4px 10px', fontSize: '11px' }}
                          onClick={() => {
                            selectTab('overview');
                            runPipelineForStock(h.symbol);
                          }}
                        >
                          Trade Plan
                        </button>
                      </td>
                    </tr>
                  ))}
                  {pageHits.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        No symbols match your filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="pagination">
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Page {safePage} of {totalPages} ({filteredHits.length} results)
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: TIME MACHINE */}
        {activeTab === 'timemachine' && (
          <>
            <section className="grid-kpi">
              <div className="kpi-card">
                <div className="kpi-label">
                  <span>Target First (1R)</span>
                </div>
                <div className="kpi-value" style={{ color: 'var(--emerald)' }}>
                  {mc ? `${(mc.p_target * 100).toFixed(1)}%` : '--'}
                </div>
                <div className="kpi-meta">{mc ? `${mc.replays.toLocaleString()} Monte Carlo paths` : ''}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">
                  <span>Stop First (-1R)</span>
                </div>
                <div className="kpi-value" style={{ color: 'var(--rose)' }}>
                  {mc ? `${(mc.p_stop * 100).toFixed(1)}%` : '--'}
                </div>
                <div className="kpi-meta">Seed {mc?.seed ?? '--'} | {mc?.bars_left ?? '--'} bars left</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">
                  <span>Still Open at 4:00 PM</span>
                </div>
                <div className="kpi-value" style={{ color: 'var(--cyan)' }}>
                  {mc ? `${(mc.p_neither * 100).toFixed(1)}%` : '--'}
                </div>
                <div className="kpi-meta">
                  Median close: ${mc?.median_close?.toFixed(2) ?? '--'} (Green {(mc?.p_green * 100 || 0).toFixed(1)}%)
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">
                  <span>Historical Win / Loss</span>
                </div>
                <div className="kpi-value">
                  {hist ? `${hist.target}W / ${hist.stop}L` : '--'}
                </div>
                <div className="kpi-meta">
                  {hist ? `${hist.triggered} triggers across ${hist.sessions} sessions (${hist.close} close)` : ''}
                </div>
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    Time Machine Fan Chart ({timemachine?.plan?.symbol || 'TSLA'})
                  </h2>
                  <p className="card-subtitle">
                    {mc
                      ? `${mc.replays.toLocaleString()} simulated sessions from ${mc.pool_sessions} historical sessions (${mc.pool_from} to ${mc.pool_to})`
                      : 'Loading simulation...'}
                  </p>
                </div>
                {timemachine?.verdict && <span className="badge badge-amber">{timemachine.verdict}</span>}
              </div>

              <TimeMachineChart timemachine={timemachine} />

              {timemachine?.note && (
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>{timemachine.note}</p>
              )}
            </section>
          </>
        )}

        {/* TAB 4: LIVE TOOLS */}
        {activeTab === 'live' && (
          <section className="grid-2">
            <div className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <Clock size={18} color="#38bdf8" />
                  <div>
                    <h2 className="card-title">NYSE Market Clock</h2>
                    <p className="card-subtitle">Runs python trader-alerts/alerts.py clock</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={runningTool === 'clock'}
                  onClick={() => runLiveEndpoint('clock', '/api/clock')}
                >
                  <Play size={13} />
                  {runningTool === 'clock' ? 'Running...' : 'Check Clock'}
                </button>
              </div>
              <pre className="terminal-box">{clockOut || 'Click "Check Clock" to query live NYSE session status.'}</pre>
            </div>

            <div className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <FileText size={18} color="#a5b4fc" />
                  <div>
                    <h2 className="card-title">Pelosi Congress PTR Index</h2>
                    <p className="card-subtitle">Runs python trader-pelosi/ptr.py index --member pelosi</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={runningTool === 'pelosi'}
                  onClick={() => runLiveEndpoint('pelosi', '/api/pelosi')}
                >
                  <Play size={13} />
                  {runningTool === 'pelosi' ? 'Fetching...' : 'Fetch PTRs'}
                </button>
              </div>
              <pre className="terminal-box">
                {pelosiOut || 'Click "Fetch PTRs" to query US House Clerk 2026 disclosures.'}
              </pre>
            </div>

            <div className="card" style={{ gridColumn: '1 / -1' }}>
              <div className="card-header">
                <div className="card-title-group">
                  <Newspaper size={18} color="#10b981" />
                  <div>
                    <h2 className="card-title">Live News Monitor</h2>
                    <p className="card-subtitle">Runs python trader-news/news.py --tickers &lt;TICKER&gt; --hours 24</p>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="search-input"
                    style={{ minWidth: 110, width: 120 }}
                    value={newsTicker}
                    onChange={(e) => setNewsTicker(e.target.value.toUpperCase())}
                    placeholder="TSLA"
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={runningTool === 'news'}
                    onClick={() => runLiveEndpoint('news', `/api/news?ticker=${encodeURIComponent(newsTicker)}`)}
                  >
                    <Play size={13} />
                    {runningTool === 'news' ? 'Fetching...' : 'Fetch Headlines'}
                  </button>
                </div>
              </div>
              <pre className="terminal-box">
                {newsOut || 'Enter a ticker symbol and click "Fetch Headlines" for live Yahoo Finance RSS + quote.'}
              </pre>
            </div>
          </section>
        )}

        {/* TAB 5: THE 11 SKILLS */}
        {activeTab === 'skills' && (
          <section className="grid-3">
            {ALL_SKILLS.map((skill) => (
              <article key={skill.cmd} className="card" style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div className="card-header">
                    <div>
                      <h3 className="card-title mono" style={{ color: 'var(--emerald)' }}>
                        {skill.cmd}
                      </h3>
                      <p className="card-subtitle">{skill.job}</p>
                    </div>
                    <span className="badge badge-neutral">{skill.category}</span>
                  </div>
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px' }}>{skill.description}</p>
                </div>
                <pre className="terminal-box" style={{ fontSize: '11px', padding: '10px' }}>
                  {skill.cli}
                </pre>
              </article>
            ))}
          </section>
        )}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <span>Day Trader Skill (MIT) | Python 3.8+ standard library + Vite/React UI</span>
          <span>Data: Yahoo Finance, Nasdaq Trader, SEC EDGAR, US House Clerk</span>
        </div>
      </footer>
    </div>
  );
}
