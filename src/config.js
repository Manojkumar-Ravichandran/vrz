import dotenv from "dotenv";

dotenv.config();

const config = {
  port: Number.parseInt(process.env.PORT || "4000", 10),
  mongoUri: process.env.MONGODB_URI || "mongodb://localhost:27017/vrz",
  cronSchedule: process.env.CRON_SCHEDULE || "* * * * *",
  disableCron: process.env.DISABLE_CRON === "true",
  concurrency: Number.parseInt(process.env.FETCH_CONCURRENCY || "5", 10),
  candleInterval: "30m",
  candleRangeInitial: process.env.CANDLE_RANGE_INITIAL || "60d",
  candleRangeRegular: process.env.CANDLE_RANGE_REGULAR || "10d",
  vixSymbol: process.env.VIX_SYMBOL || "^INDIAVIX",
  indexSymbol: process.env.INDEX_SYMBOL || "^NSEI",
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || "",
  telegramChatId: process.env.TELEGRAM_CHAT_ID || "",
  alertEnabled: process.env.ALERT_ENABLED !== "false",
  alertCron: process.env.ALERT_CRON || "* * * * *",
  alertTimezone: process.env.ALERT_TIMEZONE || "Asia/Kolkata",
  alertWindowStart: process.env.ALERT_WINDOW_START || "09:15",
  alertWindowEnd: process.env.ALERT_WINDOW_END || "15:30",
  alertIntervalMinutes: Number.parseInt(process.env.ALERT_INTERVAL_MINUTES || "30", 10),
  pivotLookback: Number.parseInt(process.env.PIVOT_LOOKBACK || "3", 10),
  pivotLookforward: Number.parseInt(process.env.PIVOT_LOOKFORWARD || "3", 10),
  minZoneWidthPct: Number.parseFloat(process.env.MIN_ZONE_WIDTH_PCT || "0.05"),
  nearPct: Number.parseFloat(process.env.NEAR_PCT || "0.4")
};

export default config;
