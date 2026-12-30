"use client";
import { RuleError } from "./hangouts.ts";

export class ApiError extends RuleError {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Calls the app's API. Failures are RuleErrors, with a message that's fine to show. */
export async function api<T>(method: string, path: string, body: unknown = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      signal: AbortSignal.timeout(15_000),
      ...(method !== "GET" && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, "Can’t connect right now. Check your internet and try again.");
  }
  const out = await res.text().then((t) => (t ? JSON.parse(t) : undefined)).catch(() => undefined);
  if (!res.ok) throw new ApiError(res.status, out?.error ?? "Something went wrong. Try again.");
  return out as T;
}
