# CryptoPulse — Live Crypto Analytics Dashboard

A real-time cryptocurrency analytics dashboard built with **React**, **Chart.js**, and the **CoinGecko public API**. No backend, no build step — just open `index.html` in a browser (or serve it locally).

## Features

- 📈 **Live price chart** with colorful gradient (cyan → blue → indigo)
- 🔄 **Auto-refreshes every 60 seconds** with countdown indicator
- 💱 **USD / INR toggle** — correct currency symbols ($ and ₹)
- 🔧 **Analysis tools** — SMA 7, SMA 25 moving average overlays + Volume bars
- ⏱️ **Time ranges** — 1D, 7D, 1M, 3M, 1Y
- 🪙 **Coin sidebar** — 12 popular coins, filterable by name/symbol
- 📊 **Stats grid** — Market Cap, 24h Volume, High/Low, ATH, Circulating Supply
- 🌑 **Dark gray theme** — clean, professional, no clutter

## Tech Stack

| Layer | Library / Tool |
|-------|---------------|
| UI    | React 18 (UMD CDN) |
| JSX   | Babel Standalone |
| Chart | Chart.js 4 |
| Data  | CoinGecko API (free, public) |
| Style | Vanilla CSS (dark gray tokens) |
| Font  | Inter (Google Fonts) |

## Project Structure

```
dashboard/
├── index.html   ← HTML entry point; loads all CDN scripts
├── style.css    ← Design tokens + all component styles (well-commented)
├── app.js       ← React app: components, API service, Chart.js logic
├── README.md    ← This file
└── .gitignore   ← Excludes OS / editor noise
```

## Running Locally

```bash
# Python 3 (no install needed)
python -m http.server 8000

# Then open:
http://localhost:8000
```

> ⚠️ Must be served (not opened as `file://`) because Babel Standalone fetches `app.js` via XHR.

## API Endpoints Used

| Purpose | URL |
|---------|-----|
| Coin data (price, cap, etc.) | `GET /coins/{id}?market_data=true` |
| Historical chart data | `GET /coins/{id}/market_chart?vs_currency=usd&days=7` |

CoinGecko free tier: ~30 calls/min, no API key required.

## Editing Guide

| What to change | Where |
|---------------|-------|
| Add/remove coins in sidebar | `POPULAR_COINS` array in `app.js` |
| Add currency (EUR, etc.) | `CURRENCIES` array in `app.js` |
| Change refresh interval | `REFRESH_MS` constant in `app.js` |
| Adjust colors/sizes | CSS variables at top of `style.css` |
| Add new stat cards | `stats` array inside `StatsGrid` component |

## License

MIT — use freely.
