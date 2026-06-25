/**
 * CryptoPulse — app.js
 * ─────────────────────────────────────────────────────────────
 * Stack : React 18 (UMD/CDN), Chart.js 4, CoinGecko public API
 * Author: (your name here)
 *
 * File sections:
 *   1. Constants & Config
 *   2. Utility Functions
 *   3. API Service
 *   4. Components
 *      a. Header
 *      b. CoinSidebar
 *      c. PricePanel
 *      d. ChartPanel
 *      e. StatsGrid
 *   5. App  (root component)
 *   6. Mount
 */

// Pull React hooks from global (UMD build)
const { useState, useEffect, useRef, useCallback } = React;

/* ─────────────────────────────────────────────────────────────
   1. CONSTANTS & CONFIG
───────────────────────────────────────────────────────────── */

/** Coins shown in the left sidebar */
const POPULAR_COINS = [
  { id: 'bitcoin',       name: 'Bitcoin',    symbol: 'BTC',  color: '#f7931a' },
  { id: 'ethereum',      name: 'Ethereum',   symbol: 'ETH',  color: '#627eea' },
  { id: 'solana',        name: 'Solana',     symbol: 'SOL',  color: '#9945ff' },
  { id: 'binancecoin',   name: 'BNB',        symbol: 'BNB',  color: '#f3ba2f' },
  { id: 'ripple',        name: 'XRP',        symbol: 'XRP',  color: '#00aae4' },
  { id: 'cardano',       name: 'Cardano',    symbol: 'ADA',  color: '#3cc8c8' },
  { id: 'dogecoin',      name: 'Dogecoin',   symbol: 'DOGE', color: '#c3a634' },
  { id: 'polkadot',      name: 'Polkadot',   symbol: 'DOT',  color: '#e6007a' },
  { id: 'chainlink',     name: 'Chainlink',  symbol: 'LINK', color: '#2a5ada' },
  { id: 'avalanche-2',   name: 'Avalanche',  symbol: 'AVAX', color: '#e84142' },
  { id: 'matic-network', name: 'Polygon',    symbol: 'MATIC',color: '#8247e5' },
  { id: 'shiba-inu',     name: 'Shiba Inu',  symbol: 'SHIB', color: '#e4a628' },
];

/** Supported display currencies */
const CURRENCIES = [
  { id: 'usd', symbol: '$',  label: 'USD', locale: 'en-US' },
  { id: 'inr', symbol: '₹', label: 'INR', locale: 'en-IN' },
];

/** Chart time-range options (label → API days value) */
const TIME_RANGES = [
  { label: '1D', days: 1   },
  { label: '7D', days: 7   },
  { label: '1M', days: 30  },
  { label: '3M', days: 90  },
  { label: '1Y', days: 365 },
];

/** Auto-refresh interval in milliseconds */
const REFRESH_MS = 60_000;

/* ─────────────────────────────────────────────────────────────
   2. UTILITY FUNCTIONS
───────────────────────────────────────────────────────────── */

/**
 * Format a number as a currency string.
 * Uses Intl.NumberFormat so ₹ and $ are applied correctly.
 */
function fmt(value, currency) {
  if (value == null) return 'N/A';
  return new Intl.NumberFormat(currency.locale, {
    style: 'currency',
    currency: currency.id.toUpperCase(),
    minimumFractionDigits: value < 1 ? 4 : 2,
    maximumFractionDigits: value < 1 ? 6 : 2,
  }).format(value);
}

/**
 * Compact number formatter for large values.
 * INR: uses Crore (Cr) / Lakh (L) suffixes.
 * USD: uses T / B / M / K.
 */
function fmtCompact(value, currency) {
  if (value == null) return 'N/A';
  const sym = currency.symbol;
  if (currency.id === 'inr') {
    if (value >= 1e12) return sym + (value / 1e12).toFixed(2) + ' T';
    if (value >= 1e7)  return sym + (value / 1e7).toFixed(2)  + ' Cr';
    if (value >= 1e5)  return sym + (value / 1e5).toFixed(2)  + ' L';
    return sym + value.toLocaleString('en-IN');
  }
  if (value >= 1e12) return sym + (value / 1e12).toFixed(2) + 'T';
  if (value >= 1e9)  return sym + (value / 1e9).toFixed(2)  + 'B';
  if (value >= 1e6)  return sym + (value / 1e6).toFixed(2)  + 'M';
  if (value >= 1e3)  return sym + (value / 1e3).toFixed(2)  + 'K';
  return sym + value.toFixed(2);
}

/**
 * Simple Moving Average (SMA) over an array of numbers.
 * Returns null for indices where not enough data exists.
 */
function calcSMA(data, period) {
  return data.map((_, i) => {
    if (i < period - 1) return null;
    const slice = data.slice(i - period + 1, i + 1);
    return slice.reduce((a, b) => a + b, 0) / period;
  });
}

/**
 * Format a UTC timestamp as a readable chart label.
 * 1-day range shows HH:MM; longer ranges show Mon DD.
 */
function fmtLabel(ts, days) {
  const d = new Date(ts);
  if (days <= 1) return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/* ─────────────────────────────────────────────────────────────
   3. API SERVICE  (CoinGecko public endpoints)
───────────────────────────────────────────────────────────── */

const API = 'https://api.coingecko.com/api/v3';

/** Fetch full market data for a coin (price, cap, ATH, etc.) */
async function getCoinData(coinId) {
  const res = await fetch(
    `${API}/coins/${coinId}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false`
  );
  if (!res.ok) throw new Error(`Coin "${coinId}" not found. Check the ID.`);
  return res.json();
}

/** Fetch historical price + volume data for chart rendering */
async function getChartData(coinId, currencyId, days) {
  const res = await fetch(
    `${API}/coins/${coinId}/market_chart?vs_currency=${currencyId}&days=${days}`
  );
  if (!res.ok) throw new Error('Failed to load chart data. Try again.');
  return res.json();
}

/* ─────────────────────────────────────────────────────────────
   4a. HEADER
   Logo | Live indicator with countdown | Currency toggle
───────────────────────────────────────────────────────────── */
function Header({ currency, setCurrency, countdown }) {
  return (
    <header className="cp-header">
      {/* Logo */}
      <div className="cp-logo">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"
            stroke="#3b82f6" strokeWidth="2.5"
            strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        CryptoPulse
      </div>

      <div className="cp-header-right">
        {/* Live refresh indicator */}
        <div className="cp-live-badge" title={`Auto-refreshes every ${REFRESH_MS / 1000}s`}>
          <span className="cp-live-dot" />
          LIVE
          {countdown !== null && (
            <span className="cp-refresh-timer">({countdown}s)</span>
          )}
        </div>

        {/* USD / INR toggle */}
        <div className="cp-currency-toggle">
          {CURRENCIES.map(c => (
            <button
              key={c.id}
              id={`btn-currency-${c.id}`}
              className={`cp-currency-btn ${currency.id === c.id ? 'active' : ''}`}
              onClick={() => setCurrency(c)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

/* ─────────────────────────────────────────────────────────────
   4b. COIN SIDEBAR
   Searchable list of popular coins
───────────────────────────────────────────────────────────── */
function CoinSidebar({ activeCoinId, onSelect }) {
  const [q, setQ] = useState('');
  const filtered = POPULAR_COINS.filter(c =>
    c.name.toLowerCase().includes(q.toLowerCase()) ||
    c.symbol.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <aside className="cp-sidebar">
      <p className="cp-sidebar-header">Markets</p>

      {/* Sidebar search filter */}
      <div className="cp-sidebar-search">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2.5">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </svg>
        <input
          id="sidebar-coin-search"
          type="text"
          placeholder="Filter…"
          value={q}
          onChange={e => setQ(e.target.value)}
        />
      </div>

      {/* Coin list */}
      <ul className="cp-coin-list">
        {filtered.map(coin => (
          <li
            key={coin.id}
            id={`sidebar-coin-${coin.id}`}
            className={`cp-coin-item ${activeCoinId === coin.id ? 'active' : ''}`}
            onClick={() => onSelect(coin.id)}
          >
            <span className="cp-coin-dot" style={{ background: coin.color }} />
            <div className="cp-coin-item-info">
              <span className="cp-coin-item-name">{coin.name}</span>
              <span className="cp-coin-item-sym">{coin.symbol}</span>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/* ─────────────────────────────────────────────────────────────
   4c. PRICE PANEL
   Coin image, name, rank, current price, 24h change badge
───────────────────────────────────────────────────────────── */
function PricePanel({ coin, currency }) {
  if (!coin) return null;
  const md     = coin.market_data;
  const price  = md.current_price[currency.id];
  const change = md.price_change_percentage_24h ?? 0;
  const isUp   = change >= 0;

  return (
    <div className="cp-price-panel">
      {/* Left: coin identity */}
      <div className="cp-coin-identity">
        <img
          src={coin.image?.large}
          alt={coin.name}
          className="cp-coin-img"
          onError={e => { e.target.style.display = 'none'; }}
        />
        <div>
          <h1 className="cp-coin-name">{coin.name}</h1>
          <p className="cp-coin-meta">
            {coin.symbol?.toUpperCase()} · Rank #{coin.market_cap_rank}
          </p>
        </div>
      </div>

      {/* Right: price + 24h change */}
      <div className="cp-price-right">
        <div className="cp-price-value">{fmt(price, currency)}</div>
        <span className={`cp-price-badge ${isUp ? 'up' : 'down'}`}>
          {isUp ? '▲' : '▼'} {Math.abs(change).toFixed(2)}% (24h)
        </span>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   4d. CHART PANEL
   Time-range buttons, tool toggles (Vol / SMA7 / SMA25), canvas
───────────────────────────────────────────────────────────── */
function ChartPanel({ coinId, currency, days, setDays }) {
  const canvasRef  = useRef(null);
  const chartInst  = useRef(null);
  const [loading,  setLoading]  = useState(true);
  const [showVol,  setShowVol]  = useState(false);
  const [showSMA7, setShowSMA7] = useState(false);
  const [showSMA25,setShowSMA25]= useState(false);

  /* Build and render the Chart.js instance */
  const buildChart = useCallback(async () => {
    if (!coinId || !canvasRef.current) return;
    setLoading(true);

    try {
      const data      = await getChartData(coinId, currency.id, days);
      const prices    = data.prices;
      const volumes   = data.total_volumes;
      const labels    = prices.map(p => fmtLabel(p[0], days));
      const priceVals = prices.map(p => p[1]);
      const volVals   = volumes.map(v => v[1]);

      // Destroy previous chart before re-drawing
      if (chartInst.current) { chartInst.current.destroy(); chartInst.current = null; }

      const ctx = canvasRef.current.getContext('2d');

      // Colorful gradient stroke: cyan → blue → indigo
      const lineGrad = ctx.createLinearGradient(0, 0, canvasRef.current.offsetWidth, 0);
      lineGrad.addColorStop(0,   '#06b6d4');
      lineGrad.addColorStop(0.5, '#3b82f6');
      lineGrad.addColorStop(1,   '#818cf8');

      // Vertical fill under the line
      const fillGrad = ctx.createLinearGradient(0, 0, 0, canvasRef.current.offsetHeight);
      fillGrad.addColorStop(0, 'rgba(59,130,246,0.28)');
      fillGrad.addColorStop(1, 'rgba(59,130,246,0)');

      const datasets = [
        {
          /* ── Main price line ── */
          label: `Price (${currency.label})`,
          data: priceVals,
          borderColor: lineGrad,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: '#3b82f6',
          pointHoverBorderColor: '#fff',
          fill: true,
          backgroundColor: fillGrad,
          tension: 0.4,
          yAxisID: 'yPrice',
        },
        ...(showSMA7 ? [{
          /* ── SMA 7 overlay ── */
          label: 'SMA 7',
          data: calcSMA(priceVals, 7),
          borderColor: '#facc15',
          borderWidth: 1.5,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
          tension: 0.4,
          yAxisID: 'yPrice',
        }] : []),
        ...(showSMA25 ? [{
          /* ── SMA 25 overlay ── */
          label: 'SMA 25',
          data: calcSMA(priceVals, 25),
          borderColor: '#f97316',
          borderWidth: 1.5,
          borderDash: [10, 5],
          pointRadius: 0,
          fill: false,
          tension: 0.4,
          yAxisID: 'yPrice',
        }] : []),
        ...(showVol ? [{
          /* ── Volume bars ── */
          label: 'Volume',
          type: 'bar',
          data: volVals,
          backgroundColor: 'rgba(129,140,248,0.25)',
          borderWidth: 0,
          borderRadius: 2,
          yAxisID: 'yVol',
        }] : []),
      ];

      chartInst.current = new Chart(ctx, {
        type: 'line',
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 500, easing: 'easeInOutQuart' },
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              display: true,
              position: 'top',
              labels: {
                color: '#71717a',
                font: { family: 'Inter', size: 11 },
                boxWidth: 12,
                padding: 14,
              },
            },
            tooltip: {
              backgroundColor: '#1a1a1f',
              titleColor: '#f4f4f5',
              bodyColor: '#71717a',
              borderColor: '#2e2e36',
              borderWidth: 1,
              padding: 12,
              titleFont: { family: 'Inter', size: 13, weight: '600' },
              bodyFont: { family: 'Inter', size: 12 },
              callbacks: {
                label: ctx => {
                  if (ctx.dataset.yAxisID === 'yVol')
                    return ` Vol: ${fmtCompact(ctx.raw, currency)}`;
                  return ` ${fmt(ctx.raw, currency)}`;
                },
              },
            },
          },
          scales: {
            x: {
              grid: { color: 'rgba(255,255,255,0.03)', drawBorder: false },
              ticks: {
                color: '#52525b',
                font: { family: 'Inter', size: 11 },
                maxTicksLimit: 8,
                maxRotation: 0,
              },
            },
            yPrice: {
              position: 'left',
              grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
              ticks: {
                color: '#52525b',
                font: { family: 'Inter', size: 11 },
                callback: v => fmtCompact(v, currency),
              },
            },
            ...(showVol ? {
              yVol: {
                position: 'right',
                grid: { display: false },
                ticks: {
                  color: '#52525b',
                  font: { family: 'Inter', size: 10 },
                  callback: v => fmtCompact(v, currency),
                },
              },
            } : {}),
          },
        },
      });
    } catch (err) {
      console.error('ChartPanel error:', err);
    } finally {
      setLoading(false);
    }
  }, [coinId, currency.id, days, showVol, showSMA7, showSMA25]);

  useEffect(() => {
    buildChart();
    return () => { if (chartInst.current) chartInst.current.destroy(); };
  }, [buildChart]);

  return (
    <div className="cp-chart-panel">

      {/* Controls: time range + analysis tools */}
      <div className="cp-chart-controls">
        {/* Time range selector */}
        <div className="cp-time-range">
          {TIME_RANGES.map(r => (
            <button
              key={r.label}
              id={`btn-range-${r.label}`}
              className={`cp-range-btn ${days === r.days ? 'active' : ''}`}
              onClick={() => setDays(r.days)}
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Analysis tool toggles */}
        <div className="cp-tools">
          <span className="cp-tools-label">Tools:</span>

          <button
            id="btn-tool-vol"
            className={`cp-tool-btn vol ${showVol ? 'active' : ''}`}
            onClick={() => setShowVol(v => !v)}
            title="Toggle Volume bars"
          >
            Vol
          </button>

          <button
            id="btn-tool-sma7"
            className={`cp-tool-btn sma7 ${showSMA7 ? 'active' : ''}`}
            onClick={() => setShowSMA7(v => !v)}
            title="Simple Moving Average — 7 periods"
          >
            SMA 7
          </button>

          <button
            id="btn-tool-sma25"
            className={`cp-tool-btn sma25 ${showSMA25 ? 'active' : ''}`}
            onClick={() => setShowSMA25(v => !v)}
            title="Simple Moving Average — 25 periods"
          >
            SMA 25
          </button>
        </div>
      </div>

      {/* Chart canvas */}
      <div className="cp-canvas-wrap">
        {loading && (
          <div className="cp-chart-loader">
            <div className="cp-spinner" />
          </div>
        )}
        <canvas ref={canvasRef} id="price-chart" />
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   4e. STATS GRID
   Market Cap, Volume, High/Low, ATH, Supply — labeled cards
───────────────────────────────────────────────────────────── */
function StatsGrid({ coin, currency }) {
  if (!coin) return null;
  const md  = coin.market_data;
  const cur = currency.id;

  const stats = [
    { id: 'market-cap',  label: 'Market Cap',      value: fmtCompact(md.market_cap[cur], currency) },
    { id: 'volume',      label: '24h Volume',       value: fmtCompact(md.total_volume[cur], currency) },
    { id: 'high-24h',    label: '24h High',         value: fmt(md.high_24h[cur], currency), color: '#22c55e' },
    { id: 'low-24h',     label: '24h Low',          value: fmt(md.low_24h[cur], currency),  color: '#ef4444' },
    { id: 'ath',         label: 'All-Time High',    value: fmt(md.ath[cur], currency) },
    { id: 'supply',      label: 'Circ. Supply',     value: fmtCompact(md.circulating_supply, { id: 'usd', symbol: '', locale: 'en-US' })
                                                           + ' ' + coin.symbol?.toUpperCase() },
  ];

  return (
    <div className="cp-stats-grid">
      {stats.map(s => (
        <div key={s.id} id={`stat-${s.id}`} className="cp-stat-card">
          <span className="cp-stat-label">{s.label}</span>
          <span className="cp-stat-value" style={s.color ? { color: s.color } : {}}>
            {s.value}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   5. APP  — root component
   Manages global state: selected coin, currency, days, refresh
───────────────────────────────────────────────────────────── */
function App() {
  const [coinId,   setCoinId]   = useState('bitcoin');
  const [currency, setCurrency] = useState(CURRENCIES[0]);
  const [days,     setDays]     = useState(7);

  const [coin,     setCoin]     = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState(null);

  // Countdown timer displayed in header (seconds until next refresh)
  const [countdown, setCountdown] = useState(REFRESH_MS / 1000);

  /* Load coin market data */
  const loadCoin = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getCoinData(coinId);
      setCoin(data);
    } catch (e) {
      setError(e.message);
      setCoin(null);
    } finally {
      setLoading(false);
    }
  }, [coinId]);

  /* Initial load + auto-refresh every REFRESH_MS */
  useEffect(() => {
    loadCoin();
    const refreshTimer = setInterval(() => {
      loadCoin();
      setCountdown(REFRESH_MS / 1000);
    }, REFRESH_MS);

    return () => clearInterval(refreshTimer);
  }, [loadCoin]);

  /* Countdown ticker (updates every second) */
  useEffect(() => {
    setCountdown(REFRESH_MS / 1000);
    const tick = setInterval(() => setCountdown(c => (c > 1 ? c - 1 : REFRESH_MS / 1000)), 1000);
    return () => clearInterval(tick);
  }, [coinId, currency.id]);

  /* Handle coin selection from sidebar */
  const handleCoinSelect = (id) => {
    setCoinId(id);
    setCoin(null);
  };

  return (
    <div id="app-wrapper" style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>

      {/* ── Header ── */}
      <Header
        currency={currency}
        setCurrency={setCurrency}
        countdown={countdown}
      />

      {/* ── Main layout ── */}
      <div className="cp-main">

        {/* Left: coin list */}
        <CoinSidebar activeCoinId={coinId} onSelect={handleCoinSelect} />

        {/* Right: content */}
        <div className="cp-content">

          {loading && !coin && (
            <div className="cp-full-loader">
              <div className="cp-spinner" />
              <span>Loading market data…</span>
            </div>
          )}

          {error && (
            <div className="cp-error-box">
              <p className="cp-error-title">Error</p>
              <p>{error}</p>
            </div>
          )}

          {coin && (
            <>
              {/* Current price bar */}
              <PricePanel coin={coin} currency={currency} />

              {/* Chart with time range + tool controls */}
              <ChartPanel
                coinId={coinId}
                currency={currency}
                days={days}
                setDays={setDays}
              />

              {/* Market stats cards */}
              <StatsGrid coin={coin} currency={currency} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   6. MOUNT
───────────────────────────────────────────────────────────── */
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
