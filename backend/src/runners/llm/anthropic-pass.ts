import { GetWebIdentityTokenCommand, STSClient } from "@aws-sdk/client-sts";

/// A pass for the Anthropic API with no stored key. The server asks AWS, as its
/// own instance role, for a signed note, trades it at Anthropic for a pass that
/// lasts minutes, and keeps one pass in memory. Neither the note nor the pass is
/// ever logged. Anthropic calls this Workload Identity Federation.

export type NoteSource = () => Promise<string>;

export interface PassSettings {
  ruleId: string;
  organizationId: string;
  workspaceId?: string;
  serviceAccountId?: string;
}

export interface PassDeps {
  note: NoteSource;
  fetch?: typeof fetch;
  now?: () => number;
  log?: (line: string) => void;
}

export interface PassKeeper {
  get(): Promise<string>;
  expiresAt(): number | null;
}

/// Carries the HTTP status of a refused exchange, so callers can tell a refusal
/// (401, 403) from a network failure.
export class PassError extends Error {
  statusCode?: number;
  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = "PassError";
    this.statusCode = statusCode;
  }
}

export const REFRESH_EARLY_MS = 120_000;
export const LAST_SAFE_MS = 30_000;

const TOKEN_URL = "https://api.anthropic.com/v1/oauth/token";
const GRANT = "urn:ietf:params:oauth:grant-type:jwt-bearer";

export function passKeeper(settings: PassSettings, deps: PassDeps): PassKeeper {
  const now = deps.now ?? Date.now;
  const send = deps.fetch ?? fetch;
  const log = deps.log ?? ((line: string) => console.log(line));
  let pending: Promise<string> | null = null;
  let held: { token: string; expiresAt: number } | null = null;

  async function exchange(): Promise<string> {
    const assertion = await deps.note();
    const body: Record<string, string> = {
      grant_type: GRANT,
      assertion,
      federation_rule_id: settings.ruleId,
      organization_id: settings.organizationId,
    };
    if (settings.workspaceId) body.workspace_id = settings.workspaceId;
    if (settings.serviceAccountId) body.service_account_id = settings.serviceAccountId;
    const res = await send(TOKEN_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const out = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new PassError(`Anthropic refused the pass exchange (${res.status}): ${out.error?.message ?? "no detail"}`, res.status);
    }
    if (!out.access_token || !out.expires_in) throw new PassError("Anthropic answered the pass exchange without a pass");
    held = { token: out.access_token, expiresAt: now() + out.expires_in * 1000 };
    log(`llm: new Anthropic pass, good until ${new Date(held.expiresAt).toISOString()}`);
    return held.token;
  }

  /// Calls that arrive together share one exchange.
  function exchangeOnce(): Promise<string> {
    pending ??= exchange().finally(() => {
      pending = null;
    });
    return pending;
  }

  return {
    async get() {
      if (held && held.expiresAt - now() > REFRESH_EARLY_MS) return held.token;
      try {
        return await exchangeOnce();
      } catch (e) {
        if (held && held.expiresAt - now() > LAST_SAFE_MS) {
          log(`llm: Anthropic pass refresh failed (${e instanceof Error ? e.message : String(e)}); still using the current pass`);
          return held.token;
        }
        throw e;
      }
    },
    expiresAt: () => held?.expiresAt ?? null,
  };
}

export interface NoteRequest {
  Audience: string[];
  SigningAlgorithm: "RS256";
  DurationSeconds: number;
}

/// Asks AWS, as the server's own role, for a fresh signed note each time. The
/// call exists only on regional STS endpoints, so a region is required.
export function stsNote(region: string, send?: (input: NoteRequest) => Promise<{ WebIdentityToken?: string }>): NoteSource {
  let client: STSClient | null = null;
  const ask =
    send ??
    ((input: NoteRequest) => {
      client ??= new STSClient({ region });
      return client.send(new GetWebIdentityTokenCommand(input));
    });
  return async () => {
    const out = await ask({ Audience: ["https://api.anthropic.com"], SigningAlgorithm: "RS256", DurationSeconds: 900 });
    if (!out.WebIdentityToken) throw new Error("AWS answered with no note");
    return out.WebIdentityToken;
  };
}

/// A fetch for the Anthropic API that carries the pass in place of a key.
export function passFetch(keeper: PassKeeper, base: typeof fetch = fetch): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.delete("x-api-key");
    headers.set("authorization", `Bearer ${await keeper.get()}`);
    return base(input, { ...init, headers });
  }) as typeof fetch;
}

/// How the server reaches the Anthropic API, decided once at start: a pass when
/// the rule and the organization are set, else the key, else not at all. The
/// pass wins over a key left in place during the move.
export type AnthropicAuth =
  | { kind: "pass"; settings: PassSettings; region: string }
  | { kind: "key"; apiKey: string }
  | null;

export interface AnthropicAuthEnv {
  ruleId?: string;
  organizationId?: string;
  workspaceId?: string;
  serviceAccountId?: string;
  stsRegion?: string;
  awsRegion?: string;
  apiKey?: string;
}

export function anthropicAuthFrom(env: AnthropicAuthEnv): AnthropicAuth {
  if (env.ruleId && env.organizationId) {
    const settings: PassSettings = { ruleId: env.ruleId, organizationId: env.organizationId };
    if (env.workspaceId) settings.workspaceId = env.workspaceId;
    if (env.serviceAccountId) settings.serviceAccountId = env.serviceAccountId;
    return { kind: "pass", settings, region: env.stsRegion || env.awsRegion || "us-east-1" };
  }
  if (env.apiKey) return { kind: "key", apiKey: env.apiKey };
  return null;
}
