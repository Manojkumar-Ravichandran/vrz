import axios from "axios";

const BASE_URL = "https://query1.finance.yahoo.com/v8/finance/chart/";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36";

export const toYahooSymbol = (symbol) => {
  if (symbol.startsWith("^")) {
    return encodeURIComponent(symbol);
  }
  const normalized = symbol.includes(".") ? symbol : `${symbol}.NS`;
  return encodeURIComponent(normalized);
};

export const fetchChart = async (symbol, { interval = "30m", range = "10d" } = {}) => {
  const yahooSymbol = toYahooSymbol(symbol);
  const url = `${BASE_URL}${yahooSymbol}?interval=${interval}&range=${range}&includePrePost=false&events=div%2Csplit`;

  const { data } = await axios.get(url, {
    headers: { "User-Agent": USER_AGENT },
    timeout: 20000
  });

  if (!data?.chart?.result?.[0]) {
    const error = data?.chart?.error?.description || "No chart data";
    throw new Error(`Yahoo chart error for ${symbol}: ${error}`);
  }

  const result = data.chart.result[0];
  const timestamps = result.timestamp || [];
  const quote = result.indicators?.quote?.[0];
  const candles = [];

  if (quote) {
    for (let i = 0; i < timestamps.length; i += 1) {
      const candle = {
        time: new Date(timestamps[i] * 1000),
        open: quote.open?.[i],
        high: quote.high?.[i],
        low: quote.low?.[i],
        close: quote.close?.[i],
        volume: quote.volume?.[i]
      };

      if (
        Number.isFinite(candle.open) &&
        Number.isFinite(candle.high) &&
        Number.isFinite(candle.low) &&
        Number.isFinite(candle.close)
      ) {
        candles.push(candle);
      }
    }
  }

  const ltp =
    result.meta?.regularMarketPrice ??
    (candles.length > 0 ? candles[candles.length - 1].close : null);

  return { candles, ltp, meta: result.meta };
};

export const fetchQuote = async (symbol) => {
  const { ltp, meta, candles } = await fetchChart(symbol, { interval: "1m", range: "1d" });
  const highs = candles.map((candle) => candle.high).filter((value) => Number.isFinite(value));
  const lows = candles.map((candle) => candle.low).filter((value) => Number.isFinite(value));
  const fallbackHigh = highs.length ? Math.max(...highs) : null;
  const fallbackLow = lows.length ? Math.min(...lows) : null;

  const dayHigh = meta?.regularMarketDayHigh ?? fallbackHigh;
  const dayLow = meta?.regularMarketDayLow ?? fallbackLow;

  const lastUpdated = meta?.regularMarketTime
    ? new Date(meta.regularMarketTime * 1000)
    : new Date();
  return { ltp, lastUpdated, dayHigh, dayLow };
};
