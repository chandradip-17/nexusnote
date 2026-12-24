import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRewrittenUrl } from "next/experimental/testing/server";
import { reuseToken, tokenExpiry } from "@/lib/database/neon";
import { proxy } from "@/proxy";

vi.mock("@/lib/auth/server", () => ({ neonAuth: () => null, hasSessionCookie: async () => false, currentUser: async () => null }));

const token = (exp: number) => `h.${btoa(JSON.stringify({ exp }))}.s`;

afterEach(() => vi.unstubAllEnvs());

describe("database tokens", () => {
  it("shares one request, then renews a minute before expiry", async () => {
    let now = 0;
    const request = vi.fn(async () => token(now / 1000 + 900));
    const get = reuseToken(request, () => now);
    await Promise.all([get(), get(), get()]);
    now = 800_000;
    await get();
    expect(request).toHaveBeenCalledTimes(1);
    now = 841_000;
    await get();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("asks again after a failure or while signed out", async () => {
    const request = vi.fn<() => Promise<string | null>>().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(null).mockResolvedValue(token(9e9));
    const get = reuseToken(request);
    await expect(get()).rejects.toThrow("offline");
    expect(await get()).toBeNull();
    expect(await get()).toBe(token(9e9));
  });

  it("treats an unreadable token as expired", () => expect(tokenExpiry("junk")).toBe(0));
});

describe("database proxy", () => {
  const request = () => new NextRequest("http://localhost/api/data/notes?select=*&id=eq.1", { headers: { authorization: "Bearer t", cookie: "session=secret" } });

  it("forwards the path, query and token, but never the session cookie", () => {
    vi.stubEnv("NEON_DATA_API_URL", "https://db.example/neondb/rest/v1");
    const response = proxy(request());
    expect(getRewrittenUrl(response as never)).toBe("https://db.example/neondb/rest/v1/notes?select=*&id=eq.1");
    const forwarded = response.headers.get("x-middleware-override-headers")!.split(",");
    expect(forwarded).toContain("authorization");
    expect(forwarded).not.toContain("cookie");
  });

  it("answers 503 when Neon is not configured", () => {
    vi.stubEnv("NEON_DATA_API_URL", "");
    expect(proxy(request()).status).toBe(503);
  });
});

describe("sign-in route", () => {
  let route: typeof import("@/app/api/auth/[...path]/route");
  beforeEach(async () => {
    route = await import("@/app/api/auth/[...path]/route");
  });
  const post = (origin: string) =>
    route.POST(new Request("http://localhost/api/auth/sign-in/email", { method: "POST", headers: { host: "localhost", origin } }), { params: Promise.resolve({ path: ["sign-in", "email"] }) });

  it("answers a signed-out session check without asking Neon", async () => {
    const response = await route.GET(new Request("http://localhost/api/auth/get-session"), { params: Promise.resolve({ path: ["get-session"] }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toBeNull();
  });

  it("refuses other sites, and says so when accounts are off", async () => {
    expect((await post("https://evil.example")).status).toBe(403);
    expect((await post("http://localhost")).status).toBe(503);
  });
});
