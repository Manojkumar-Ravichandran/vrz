# VRZ Nifty-50 Dashboard Backend

Node.js + Express + MongoDB backend for a Nifty-50 VRZ High/Low zone dashboard.

## What This Does
- Pulls 30-minute candles for all Nifty-50 symbols from Yahoo Finance.
- Detects VRZ High/Low zones and stores multiple zones per stock.
- Invalidates zones when price breaks above/below the zone.
- Exposes a single API endpoint: `GET /api/vrz`.
- Updates every 1 minute via cron.

## VRZ Zone Logic (Implemented)
- **Pivot-based zones**: A VRZ High/Low is created when a candle is a local pivot high/low using `PIVOT_LOOKBACK` and `PIVOT_LOOKFORWARD`.
- **Zone band**:
  - VRZ High zone = candle body top → candle high.
  - VRZ Low zone = candle low → candle body bottom.
- **Breakout rule**:
  - VRZ High breaks when a later candle **closes above** the zone high.
  - VRZ Low breaks when a later candle **closes below** the zone low.
- **Near rule** (`NEAR_PCT`):
  - VRZ High: price is inside the zone or within `NEAR_PCT` below the zone.
  - VRZ Low: price is inside the zone or within `NEAR_PCT` above the zone.

Adjust these rules in `src/services/vrz.js` if your VRZ strategy differs.

## API
`GET /api/vrz`

Response:
```json
{
  "totalInstruments": 50,
  "vrzHigh": 6,
  "vrzLow": 4,
  "stocks": [
    {
      "symbol": "RELIANCE",
      "ltp": 2895.15,
      "nearZone": "VRZ_HIGH",
      "zonePrice": 2905.0,
      "distancePercent": 0.34
    }
  ],
  "index": {
    "symbol": "NIFTY 50",
    "ltp": 21944.3,
    "dayHigh": 22112.1,
    "dayLow": 21880.6,
    "lastUpdated": "2026-02-04T17:05:00.000Z"
  },
  "vix": {
    "symbol": "INDIAVIX",
    "value": 13.82,
    "lastUpdated": "2026-02-04T17:05:00.000Z"
  },
  "lastUpdated": "2026-02-04T17:05:00.000Z"
}
```

## Setup (Local)
```bash
npm install
cp .env.example .env
npm run dev
```

## Environment Variables
```bash
PORT=4000
MONGODB_URI=mongodb://localhost:27017/vrz
CRON_SCHEDULE=* * * * *
DISABLE_CRON=false
FETCH_CONCURRENCY=5
CANDLE_RANGE_INITIAL=60d
CANDLE_RANGE_REGULAR=10d
VIX_SYMBOL=^INDIAVIX
INDEX_SYMBOL=^NSEI
PIVOT_LOOKBACK=3
PIVOT_LOOKFORWARD=3
MIN_ZONE_WIDTH_PCT=0.05
NEAR_PCT=0.4
TELEGRAM_BOT_TOKEN=...
TELEGRAM_CHAT_ID=...
ALERT_ENABLED=true
ALERT_CRON=* * * * *
ALERT_TIMEZONE=Asia/Kolkata
ALERT_WINDOW_START=09:15
ALERT_WINDOW_END=15:30
ALERT_INTERVAL_MINUTES=30
```

## Telegram Alerts
- Sends a summary alert every 30 minutes during market hours (default 09:15-15:30 IST, Mon-Fri).
- Includes Nifty 50 LTP/high/low, India VIX, and VRZ High/Low counts.
- Controlled via `ALERT_*` variables in `.env`.

## Data Notes
- Yahoo Finance chart API is unofficial; it can rate-limit. Use `FETCH_CONCURRENCY` to tune.
- Nifty-50 symbols are stored in `src/data/nifty50.js`. Update this file if the index changes.

## Free Deployment Guide

### MongoDB Atlas (Free M0)
1. Create a free-tier cluster.
2. Create a database user and allow IP access (or allow all for testing).
3. Copy the connection string into `MONGODB_URI`.

Docs: https://www.mongodb.com/atlas/database

### Render (Free Web Service)
1. Create a new Web Service from your repo.
2. Set the build command to `npm install`.
3. Set the start command to `npm start`.
4. Add your environment variables in Render.

Docs: https://render.com/docs/free

### Koyeb (Free Web Service)
1. Create a new Service from your repo.
2. Choose `npm install` as the build step.
3. Set the run command to `npm start`.
4. Add environment variables.

Docs: https://www.koyeb.com/pricing

## Files
- `src/services/yahoo.js`: Yahoo Finance fetcher.
- `src/services/vrz.js`: Zone detection and proximity logic.
- `src/services/scheduler.js`: 1-minute cron job.
- `src/routes/vrz.js`: API endpoint.
- `src/models/*.js`: MongoDB schemas.

