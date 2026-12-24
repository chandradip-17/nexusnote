import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkspaceMeta } from "@/types";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
const mine: WorkspaceMeta = { id: "w1", name: "My workspace", kind: "cloud" };
const cloud = vi.hoisted(() => ({ signedIn: vi.fn<() => Promise<boolean>>(), list: vi.fn() }));
vi.mock("@/lib/database/client", () => ({ browserDb: () => ({}), isSignedIn: cloud.signedIn }));
vi.mock("@/lib/database/cloud", async () => {
  const { emptyWorkspace } = await import("@/lib/demo/seed");
  return { listCloudWorkspaces: cloud.list, createCloudWorkspace: vi.fn(), cloudRepository: () => ({ load: async () => emptyWorkspace(), save: async () => undefined }) };
});

const saved = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) });
vi.stubGlobal("BroadcastChannel", undefined);
vi.stubGlobal("window", { addEventListener: () => undefined });
vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible" });

describe("opening the app with accounts on", () => {
  let app: typeof import("@/stores/workspace");
  const state = () => app.useWorkspace.getState();
  beforeEach(async () => {
    saved.clear();
    vi.resetModules();
    cloud.signedIn.mockReset().mockResolvedValue(true);
    cloud.list.mockReset().mockResolvedValue([mine]);
    app = await import("@/stores/workspace");
  });

  it("opens the demo without waiting for the sign-in check", async () => {
    cloud.signedIn.mockReturnValue(new Promise(() => undefined));
    await app.bootWorkspace();
    expect(state()).toMatchObject({ status: "ready", meta: { id: "demo" } });
  });

  it("adds cloud workspaces to the list once they arrive", async () => {
    await app.bootWorkspace();
    await vi.waitFor(() => expect(state().workspaces.map((w) => w.id)).toEqual(["w1", "demo"]));
    expect(state().meta.id).toBe("demo");
  });

  it("opens the account's workspace after signing in, even if the demo was open before", async () => {
    saved.set("nexusnote:active", "demo");
    app.openCloudNext();
    await app.bootWorkspace();
    expect(state()).toMatchObject({ status: "ready", meta: { id: "w1" } });
    expect(saved.get("nexusnote:active")).toBe("w1");
  });

  it("falls back to the demo when the cloud is down, and returns to the cloud workspace next time", async () => {
    saved.set("nexusnote:active", "w1");
    cloud.list.mockRejectedValue(new Error("offline"));
    await app.bootWorkspace();
    expect(state()).toMatchObject({ status: "ready", meta: { id: "demo" } });
    expect(saved.get("nexusnote:active")).toBe("w1");
  });
});
