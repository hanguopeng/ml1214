export const SERVER_VERSION: string;
export const BOARDS: string[];
export function issueToken(secret: string, userId: number, nowMs: number, ttlMs?: number): string;
export function verifyToken(secret: string, token: string, nowMs: number): number | null;
export function defaultSeason(board: string, nowMs: number): string;
export interface AppOptions {
  dbPath?: string;
  secret?: string;
  now?: () => number;
  maxBody?: number;
  cors?: string;
  rateLimitPerMin?: number;
}
export function createApp(options?: AppOptions): {
  handler: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>;
  db: unknown;
  close: () => void;
};
export function startServer(options?: AppOptions): {
  server: import('node:http').Server;
  app: ReturnType<typeof createApp>;
  listen: (port?: number, host?: string) => Promise<{ address: string; port: number }>;
  close: () => Promise<void>;
};
