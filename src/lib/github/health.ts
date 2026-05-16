import { fetch } from "@tauri-apps/plugin-http";

export interface HealthResult {
  login: string | null;
  rateLimitRemaining: number;
  rateLimitReset: number;
  error?: string;
}

export async function checkTokenHealth(token?: string): Promise<HealthResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github.v3+json",
      "User-Agent": "GHunter/0.1",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch("https://api.github.com/user", {
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const remaining = parseInt(
      response.headers.get("X-RateLimit-Remaining") || "0",
      10
    );
    const reset = parseInt(
      response.headers.get("X-RateLimit-Reset") || "0",
      10
    );

    if (response.ok) {
      const data = await response.json();
      return {
        login: data.login,
        rateLimitRemaining: remaining,
        rateLimitReset: reset,
      };
    }

    if (response.status === 401) {
      return {
        login: null,
        rateLimitRemaining: 0,
        rateLimitReset: 0,
        error: "Invalid or expired token",
      };
    }
    if (response.status === 403) {
      const body = await response.text().catch(() => "");
      return {
        login: null,
        rateLimitRemaining: remaining,
        rateLimitReset: reset,
        error: body.slice(0, 100) || "Rate limited",
      };
    }
    return {
      login: null,
      rateLimitRemaining: 0,
      rateLimitReset: 0,
      error: `HTTP ${response.status}`,
    };
  } catch (err) {
    clearTimeout(timeout);
    if ((err as Error).name === "AbortError") {
      return {
        login: null,
        rateLimitRemaining: 0,
        rateLimitReset: 0,
        error: "Request timed out",
      };
    }
    return {
      login: null,
      rateLimitRemaining: 0,
      rateLimitReset: 0,
      error: "Network error, please try again",
    };
  }
}
