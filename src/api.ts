import pino from "pino";
import { Pool } from "pg";
import Redis from "ioredis";
import express from "express";
import pinoHttp from "pino-http";
import { loadConfig } from "./config.js";

const config = loadConfig();
const logger = pino({ level: config.logLevel });
const app = express();
app.use(express.json());
app.use(pinoHttp({ logger }));

const pg = new Pool({ connectionString: config.databaseUrl });
const redis = new Redis(config.redisUrl);

app.get("/health", async (_req, res) => {
  res.json({ status: "ok" });
});

// Skeleton handlers. Wire up real logic in src/links.ts in the next pass.
app.post("/shorten", (_req, res) => res.status(501).json({ error: "not_implemented" }));
app.get("/links/:slug/stats", (_req, res) => res.status(501).json({ error: "not_implemented" }));
app.delete("/links/:slug", (_req, res) => res.status(501).json({ error: "not_implemented" }));
app.get("/:slug", (_req, res) => res.status(501).json({ error: "not_implemented" }));

const server = app.listen(config.port, () => {
  logger.info({ port: config.port }, "url-shortener api listening");
});

const shutdown = async (signal: string): Promise<void> => {
  logger.info({ signal }, "shutting down");
  server.close();
  await Promise.allSettled([redis.quit(), pg.end()]);
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
