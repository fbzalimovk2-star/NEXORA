import "server-only";
import { cookies } from "next/headers";
import type { State } from "../repository";

const url = "https://zikognlwfyzdqookjsjl.supabase.co";
export const enabled = process.env.NEXT_PUBLIC_NEXORA_MODE === "supabase";
const origin = process.env.NEXORA_ORIGIN;
export const secure = origin?.startsWith("https://") ?? false;
export const cookieName = secure ? "__Host-nexora" : "nexora_session";
export const cookieOptions = {
  httpOnly: true,
  secure,
  sameSite: "strict" as const,
  path: "/",
};
export class Failure extends Error {
  constructor(readonly status: number) {
    super("Request rejected");
  }
}
export function problem(err: unknown) {
  return new Response(null, {
    status:
      err instanceof Failure
        ? err.status
        : err instanceof SyntaxError
          ? 400
          : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
export async function input(req: Request) {
  if (!enabled) throw new Failure(404);
  const from = req.headers.get("origin");
  const permitted = origin
    ? from === origin && secure
    : /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(from ?? "");
  if (
    !from ||
    !permitted ||
    new URL(from).host !== req.headers.get("host") ||
    req.headers.get("content-type") !== "application/json"
  )
    throw new Failure(403);
  const raw = await req.text();
  if (raw.length > 100000) throw new Failure(413);
  const body = JSON.parse(raw);
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Failure(400);
  return body;
}
export async function session() {
  return (await cookies()).get(cookieName)?.value;
}
export async function call(
  path: string,
  token: string | undefined,
  payload?: object,
) {
  const key = process.env.NEXORA_PUBLISHABLE_KEY;
  if (
    !enabled ||
    !key?.startsWith("sb_publishable_") ||
    process.env.NEXORA_SUPABASE_URL !== url
  )
    throw new Failure(503);
  return fetch(url + path, {
    method: "POST",
    headers: {
      apikey: key,
      ...(token ? { Authorization: "Bearer " + token } : {}),
      "Content-Type": "application/json",
    },
    body: payload ? JSON.stringify(payload) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(18000),
  });
}
export async function rpc(
  token: string | undefined,
  operation: "read" | "commit" | "export",
  args: object,
): Promise<State> {
  if (!token) throw new Failure(401);
  const res = await call("/rest/v1/rpc/nexora_" + operation, token, args);
  if (!res.ok) {
    const code = (await res.json()).code;
    throw new Failure(
      res.status === 401
        ? 401
        : code === "40001"
          ? 409
          : code === "42501" || res.status === 403
            ? 403
            : res.status === 400 || res.status === 409
              ? 422
              : 503,
    );
  }
  const state = await res.json();
  if (!state?.spaces?.length) throw new Failure(401);
  return state;
}
export async function signedIn() {
  if (!enabled) return false;
  try {
    await rpc(await session(), "read", { with_data: false });
    return true;
  } catch (e) {
    if (e instanceof Failure && [401, 403].includes(e.status)) return false;
    throw e;
  }
}
