import express from "express";
import mongoose from "mongoose";
import path from "path";
import config from "./config.js";
import vrzRoutes from "./routes/vrz.js";
import { startScheduler } from "./services/scheduler.js";
import { startAlertScheduler } from "./services/alerts.js";

const app = express();
const publicDir = path.resolve(process.cwd(), "public");

app.use(express.json());
app.use(express.static(publicDir));
app.get("/", (req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "vrz-dashboard" });
});
app.use("/api/vrz", vrzRoutes);

mongoose
  .connect(config.mongoUri)
  .then(() => {
    app.listen(config.port, () => {
      console.log(`[vrz] API listening on ${config.port}`);
    });
    startScheduler();
    startAlertScheduler();
  })
  .catch((error) => {
    console.error("[vrz] Mongo connection failed:", error.message);
    process.exit(1);
  });
