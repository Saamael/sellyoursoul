// The smallest slice of D1 that src/keys/ uses. D1Database satisfies it.

export interface Stmt {
  bind(...values: unknown[]): Stmt;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ meta?: { changes?: number } }>;
}

export interface Db {
  prepare(sql: string): Stmt;
  /** All statements commit together, or none do. */
  batch(statements: Stmt[]): Promise<unknown[]>;
}
