// One place that turns the Worker's env into a model client.
// With MODEL_STUB=1 the caller passes the stub in (it lives under test/, so src/ never imports it).

import { ConfigError, requireSecrets } from "../config.ts";
import type { Env } from "../env.ts";
import { createAnthropicClient } from "./client.ts";
import type { AnthropicClient, ClientConfig } from "./client.ts";

export interface FactoryOptions {
  /** Used when `env.MODEL_STUB` is "1". */
  stub?: AnthropicClient;
  /** Extra client settings (fetch, timeouts, retries). The key always comes from the env. */
  client?: Omit<ClientConfig, "apiKey">;
}

export function createModelClient(
  env: Pick<Env, "MODEL_STUB" | "ANTHROPIC_API_KEY">,
  opts: FactoryOptions = {}
): AnthropicClient {
  if (env.MODEL_STUB === "1") {
    if (!opts.stub) throw new ConfigError(["MODEL_STUB"], "model stub is on but no stub client was given for");
    return opts.stub;
  }
  requireSecrets(env, ["ANTHROPIC_API_KEY"]);
  return createAnthropicClient({ ...opts.client, apiKey: env.ANTHROPIC_API_KEY as string });
}
