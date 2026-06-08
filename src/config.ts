export interface Config {
  port: number;
  baseUrl: string;
  databaseUrl: string;
  redisUrl: string;
  clickStreamKey: string;
  idRangeSize: number;
  writeLimitPerMin: number;
  logLevel: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 3000),
    baseUrl: env.BASE_URL ?? "http://localhost:3000",
    databaseUrl: env.DATABASE_URL ?? "postgres://shortener:shortener@localhost:5432/shortener",
    redisUrl: env.REDIS_URL ?? "redis://localhost:6379",
    clickStreamKey: env.CLICK_STREAM_KEY ?? "clicks",
    idRangeSize: Number(env.ID_RANGE_SIZE ?? 1000),
    writeLimitPerMin: Number(env.WRITE_LIMIT_PER_MIN ?? 20),
    logLevel: env.LOG_LEVEL ?? "info",
  };
}
