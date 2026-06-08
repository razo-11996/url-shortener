import pino from "pino";
import { Pool } from "pg";
import Redis from "ioredis";
import { loadConfig } from "./config.js";

const config = loadConfig();
const logger = pino({ level: config.logLevel });
const pg = new Pool({ connectionString: config.databaseUrl });
const redis = new Redis(config.redisUrl);

const GROUP = "analytics";
const CONSUMER = `worker-${process.pid}`;

async function ensureGroup(): Promise<void> {
  try {
    await redis.xgroup("CREATE", config.clickStreamKey, GROUP, "$", "MKSTREAM");
    logger.info({ group: GROUP }, "consumer group created");
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes("BUSYGROUP")) return;
    throw err;
  }
}

async function loop(): Promise<void> {
  await ensureGroup();
  logger.info({ stream: config.clickStreamKey, consumer: CONSUMER }, "analytics worker started");

  // Skeleton consumer loop. Implementation will parse entries and INSERT to `clicks`.
  // For now we just block-read so the process stays alive and proves the topology works.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const entries = await redis.xreadgroup(
      "GROUP",
      GROUP,
      CONSUMER,
      "COUNT",
      100,
      "BLOCK",
      5000,
      "STREAMS",
      config.clickStreamKey,
      ">",
    );
    if (entries) {
      logger.debug({ count: Array.isArray(entries) ? entries.length : 0 }, "received batch");
    }
  }
}

loop().catch((err) => {
  logger.error({ err }, "worker crashed");
  process.exit(1);
});

const shutdown = async (signal: string): Promise<void> => {
  logger.info({ signal }, "shutting down");
  await Promise.allSettled([redis.quit(), pg.end()]);
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
