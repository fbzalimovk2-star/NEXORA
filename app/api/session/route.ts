import { NextResponse } from "next/server";
import {
  call,
  cookieName,
  cookieOptions,
  Failure,
  input,
  problem,
  rpc,
  session,
} from "../../lib/session";
export async function POST(req: Request) {
  try {
    const { action, email, password } = await input(req);
    const result = new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
    if (action === "logout") {
      const token = await session();
      if (token) {
        const response = await call("/auth/v1/logout?scope=local", token);
        if (!response.ok && response.status !== 401 && response.status !== 403)
          throw new Failure(503);
      }
      result.cookies.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
      return result;
    }
    if (
      action !== "login" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      email.length > 254 ||
      password.length > 1024 ||
      !password
    )
      throw new Failure(400);
    const response = await call(
      "/auth/v1/token?grant_type=password",
      undefined,
      { email: email.trim(), password },
    );
    if (!response.ok) throw new Failure(response.status === 429 ? 429 : 401);
    const { access_token: token, expires_in: seconds } = await response.json();
    try {
      await rpc(token, "read", { with_data: false });
    } catch (err) {
      await call("/auth/v1/logout?scope=local", token);
      throw err;
    }
    result.cookies.set(cookieName, token, {
      ...cookieOptions,
      maxAge: Math.min(3600, seconds),
    });
    return result;
  } catch (error) {
    return problem(error);
  }
}
