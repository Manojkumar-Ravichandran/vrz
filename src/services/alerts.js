import axios from "axios";
import cron from "node-cron";
import config from "../config.js";
import { NIFTY50_SYMBOLS } from "../data/nifty50.js";
import Instrument from "../models/Instrument.js";
import Zone from "../models/Zone.js";
import SystemState from "../models/SystemState.js";
import { evaluateProximity } from "./vrz.js";
import { fetchQuote } from "./yahoo.js";

const formatNumber = (value, decimals = 2) =>
  Number.isFinite(value) ? Number.parseFloat(value.toFixed(decimals)) : "--";

const parseTimeToMinutes = (timeValue) => {
  if (!timeValue) return null;
  const [hour, minute] = timeValue.split(":").map((value) => Number.parseInt(value, 10));
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return hour * 60 + minute;
};

const getIndiaTimeParts = (date) => {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: config.alertTimezone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });

  const parts = formatter.formatToParts(date);
  const values = {};
  for (const part of parts) {
    values[part.type] = part.value;
  }

  return {
    weekday: values.weekday,
    year: values.year,
    month: values.month,
    day: values.day,
    hour: Number.parseInt(values.hour, 10),
    minute: Number.parseInt(values.minute, 10),
    second: Number.parseInt(values.second, 10)
  };
};

const isMarketDay = (weekday) => ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(weekday);

const shouldSendNow = (date) => {
  const parts = getIndiaTimeParts(date);
  if (!isMarketDay(parts.weekday)) return { ok: false, slotId: null };

  const minutesNow = parts.hour * 60 + parts.minute;
  const windowStart = parseTimeToMinutes(config.alertWindowStart) ?? 555;
  const windowEnd = parseTimeToMinutes(config.alertWindowEnd) ?? 930;
  if (minutesNow < windowStart || minutesNow > windowEnd) return { ok: false, slotId: null };

  if (parts.minute % config.alertIntervalMinutes !== 0) return { ok: false, slotId: null };

  const slotId = `${parts.year}-${parts.month}-${parts.day} ${String(parts.hour).padStart(2, "0")}:${String(
    parts.minute
  ).padStart(2, "0")}`;

  return { ok: true, slotId };
};

const buildCounts = async () => {
  const [instruments, zones, state, indexQuote, vixQuote] = await Promise.all([
    Instrument.find({}),
    Zone.find({ isActive: true }),
    SystemState.findOne({ key: "vrz" }),
    fetchQuote(config.indexSymbol),
    fetchQuote(config.vixSymbol)
  ]);

  const zoneMap = new Map();
  for (const zone of zones) {
    if (!zoneMap.has(zone.symbol)) zoneMap.set(zone.symbol, []);
    zoneMap.get(zone.symbol).push(zone);
  }

  let vrzHigh = 0;
  let vrzLow = 0;

  for (const instrument of instruments) {
    const symbolZones = zoneMap.get(instrument.symbol) || [];
    let best = null;
    for (const zone of symbolZones) {
      const proximity = evaluateProximity(instrument.ltp, zone, config.nearPct);
      if (!proximity) continue;
      const candidate = { type: zone.type, distancePercent: proximity.distancePercent };
      if (!best || candidate.distancePercent < best.distancePercent) {
        best = candidate;
      }
    }

    if (best?.type === "VRZ_HIGH") vrzHigh += 1;
    if (best?.type === "VRZ_LOW") vrzLow += 1;
  }

  return {
    totalInstruments: NIFTY50_SYMBOLS.length,
    vrzHigh,
    vrzLow,
    index: {
      ltp: indexQuote?.ltp,
      dayHigh: indexQuote?.dayHigh,
      dayLow: indexQuote?.dayLow
    },
    vix: {
      value: vixQuote?.ltp
    },
    lastUpdated: state?.lastUpdated || state?.lastRunAt || null
  };
};

const sendTelegramAlert = async (payload, timeLabel) => {
  if (!config.telegramBotToken || !config.telegramChatId) return;

  const messageLines = [
    `VRZ Alert (${timeLabel} IST)`,
    `Nifty 50: LTP ${formatNumber(payload.index.ltp)} | H ${formatNumber(payload.index.dayHigh)} | L ${formatNumber(
      payload.index.dayLow
    )}`,
    `India VIX: ${formatNumber(payload.vix.value)}`,
    `VRZ High Nearby: ${payload.vrzHigh}`,
    `VRZ Low Nearby: ${payload.vrzLow}`,
    `Total Instruments: ${payload.totalInstruments}`,
    payload.lastUpdated ? `Data Updated: ${new Date(payload.lastUpdated).toLocaleString("en-GB")}` : ""
  ].filter(Boolean);

  const text = messageLines.join("\n");

  await axios.post(`https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`, {
    chat_id: config.telegramChatId,
    text
  });
};

export const startAlertScheduler = () => {
  if (!config.alertEnabled) {
    console.warn("[vrz] Alerts disabled via ALERT_ENABLED=false");
    return;
  }

  if (!config.telegramBotToken || !config.telegramChatId) {
    console.warn("[vrz] Telegram alert not configured (missing token/chat id)");
    return;
  }

  cron.schedule(
    config.alertCron,
    async () => {
      try {
        const now = new Date();
        const { ok, slotId } = shouldSendNow(now);
        if (!ok || !slotId) return;

        const state = await SystemState.findOne({ key: "vrz_alert" });
        if (state?.lastAlertSlot === slotId) return;

        const parts = getIndiaTimeParts(now);
        const timeLabel = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;

        const payload = await buildCounts();
        await sendTelegramAlert(payload, timeLabel);

        await SystemState.updateOne(
          { key: "vrz_alert" },
          { $set: { lastAlertAt: now, lastAlertSlot: slotId, lastError: null } },
          { upsert: true }
        );
      } catch (error) {
        await SystemState.updateOne(
          { key: "vrz_alert" },
          { $set: { lastError: error.message } },
          { upsert: true }
        );
        console.error("[vrz] Alert scheduler failed:", error.message);
      }
    },
    { timezone: config.alertTimezone }
  );
};
