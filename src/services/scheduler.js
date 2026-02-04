import cron from "node-cron";
import pLimit from "p-limit";
import config from "../config.js";
import { NIFTY50_SYMBOLS } from "../data/nifty50.js";
import Zone from "../models/Zone.js";
import Instrument from "../models/Instrument.js";
import SystemState from "../models/SystemState.js";
import { fetchChart } from "./yahoo.js";
import { detectZones, findBreakoutInCandles } from "./vrz.js";

const limiter = pLimit(config.concurrency);

const upsertZone = async (symbol, zone) => {
  const base = {
    symbol,
    type: zone.type,
    timeframe: "30m",
    zoneHigh: zone.zoneHigh,
    zoneLow: zone.zoneLow,
    zonePrice: zone.zonePrice,
    sourceTime: zone.sourceTime,
    sourceCandle: zone.sourceCandle
  };

  await Zone.updateOne(
    { symbol, type: zone.type, sourceTime: zone.sourceTime },
    { $setOnInsert: base },
    { upsert: true }
  );

  if (zone.isActive === false) {
    await Zone.updateOne(
      { symbol, type: zone.type, sourceTime: zone.sourceTime },
      { $set: { isActive: false, brokenAt: zone.brokenAt, breakPrice: zone.breakPrice } }
    );
  }
};

const invalidateZones = async (symbol, ltp, newCandles, latestCandleTime) => {
  const activeZones = await Zone.find({ symbol, isActive: true });
  for (const zone of activeZones) {
    const ltpBreak =
      (zone.type === "VRZ_HIGH" && ltp > zone.zoneHigh) ||
      (zone.type === "VRZ_LOW" && ltp < zone.zoneLow);

    const breakout = !ltpBreak && newCandles.length > 0 ? findBreakoutInCandles(newCandles, zone) : null;

    if (ltpBreak || breakout) {
      const brokenAt = breakout?.time || new Date();
      const breakPrice = breakout?.price || ltp;
      await Zone.updateOne(
        { _id: zone._id },
        { $set: { isActive: false, brokenAt, breakPrice } }
      );
    } else {
      await Zone.updateOne(
        { _id: zone._id },
        { $set: { lastCheckedAt: latestCandleTime } }
      );
    }
  }
};

const processSymbol = async (symbol) => {
  const instrument = await Instrument.findOne({ symbol });
  const range = instrument ? config.candleRangeRegular : config.candleRangeInitial;

  const { candles, ltp, meta } = await fetchChart(symbol, {
    interval: config.candleInterval,
    range
  });

  if (!candles.length || !Number.isFinite(ltp)) {
    return;
  }

  const zones = detectZones(candles, config);
  for (const zone of zones) {
    await upsertZone(symbol, zone);
  }

  const latestCandleTime = candles[candles.length - 1].time;
  const newCandles = instrument?.lastCandleTime
    ? candles.filter((candle) => candle.time > instrument.lastCandleTime)
    : candles;

  await invalidateZones(symbol, ltp, newCandles, latestCandleTime);

  const lastUpdated = meta?.regularMarketTime
    ? new Date(meta.regularMarketTime * 1000)
    : new Date();

  await Instrument.updateOne(
    { symbol },
    { $set: { ltp, lastUpdated, lastCandleTime: latestCandleTime } },
    { upsert: true }
  );
};

export const runOnce = async () => {
  const startedAt = new Date();
  await SystemState.updateOne(
    { key: "vrz" },
    { $set: { lastRunAt: startedAt, lastError: null } },
    { upsert: true }
  );

  const tasks = NIFTY50_SYMBOLS.map((symbol) =>
    limiter(() =>
      processSymbol(symbol).catch((error) => {
        console.error(`[vrz] ${symbol} failed:`, error.message);
      })
    )
  );

  await Promise.all(tasks);

  await SystemState.updateOne(
    { key: "vrz" },
    { $set: { lastUpdated: new Date() } },
    { upsert: true }
  );
};

export const startScheduler = () => {
  if (config.disableCron) {
    console.warn("[vrz] Scheduler disabled via DISABLE_CRON=true");
    return;
  }

  runOnce().catch((error) => {
    console.error("[vrz] Initial run failed:", error.message);
  });

  cron.schedule(config.cronSchedule, () => {
    runOnce().catch((error) => {
      console.error("[vrz] Scheduled run failed:", error.message);
    });
  });
};
