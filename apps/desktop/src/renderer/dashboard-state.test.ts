import fixture from "@usageatlas/contracts/fixtures/dashboard-v2.json";
import type { DashboardSnapshot } from "@usageatlas/contracts";
import { describe, expect, it } from "vitest";
import { dashboardFailure, dashboardIsLoading, initialDashboardState, latestDashboardState } from "./dashboard-state";

function emptySnapshot(): DashboardSnapshot {
  const snapshot = structuredClone(fixture) as DashboardSnapshot;
  snapshot.providers = snapshot.providers.map(provider => ({ ...provider,
    windows: [], analytics: null, identity: null, credits: null, updatedAt: null,
    error: { code: "provider_not_refreshed", message: "Waiting for collection.", retryable: true }
  }));
  return snapshot;
}

describe("dashboard display state", () => {
  it("rejects old IPC replies after an account change or a newer snapshot event", () => {
    const newer = { ...initialDashboardState, revision: 12 };
    const older = { ...initialDashboardState, revision: 11, snapshot: emptySnapshot() };
    expect(latestDashboardState(newer, older)).toBe(newer);
    expect(latestDashboardState(newer, newer)).toBe(newer);
    expect(latestDashboardState(older, newer)).toBe(newer);
  });
  it("shows loading instead of zeros before first collection", () => {
    expect(dashboardIsLoading(initialDashboardState)).toBe(true);
    const state = { ...initialDashboardState, snapshot: emptySnapshot() };
    expect(dashboardIsLoading(state)).toBe(true);
    expect(dashboardFailure(state)).toBeNull();
  });
  it("keeps cached usage visible during a refresh", () => {
    expect(dashboardIsLoading({ ...initialDashboardState, snapshot: fixture as DashboardSnapshot })).toBe(false);
  });
  it("offers retry after a failed first collection instead of showing zero usage", () => {
    const snapshot = emptySnapshot();
    for (const provider of snapshot.providers)
      provider.error = { code: "network_error", message: "offline", retryable: true };
    const state = { ...initialDashboardState, snapshot, refreshing: false };
    expect(dashboardIsLoading(state)).toBe(false);
    expect(dashboardFailure(state)).toEqual({
      message: "Usage could not be loaded. Check your connection and try again.", retry: true
    });
  });
  it("points to Sources instead of a retry when every tool waits on a sign-in or setup step", () => {
    const snapshot = emptySnapshot();
    const codes = ["auth_required", "credentials_invalid", "credentials_missing", "credentials_unsupported"];
    snapshot.providers.forEach((provider, index) => {
      provider.error = { code: codes[index % codes.length]!, message: "needs setup", retryable: false };
    });
    const state = { ...initialDashboardState, snapshot, refreshing: false };
    expect(snapshot.providers.filter(provider => provider.enabled).length).toBeGreaterThan(1);
    expect(dashboardFailure(state)).toEqual({
      message: "UsageAtlas can't read any of your tools on this computer yet. Settings → Sources shows why for each one.",
      retry: false
    });

    snapshot.providers.forEach((provider, index) => { provider.enabled = index === 0; });
    expect(dashboardFailure(state)).toEqual({
      message: `UsageAtlas can't read ${snapshot.providers[0]!.name} on this computer yet. Settings → Sources shows why.`,
      retry: false
    });
  });
  it("still offers a retry when any failed tool might recover on its own", () => {
    const snapshot = emptySnapshot();
    for (const provider of snapshot.providers)
      provider.error = { code: "credentials_unsupported", message: "unreadable", retryable: false };
    snapshot.providers[0]!.error = { code: "network_error", message: "offline", retryable: true };
    const state = { ...initialDashboardState, snapshot, refreshing: false };
    expect(dashboardFailure(state)?.retry).toBe(true);
    expect(dashboardFailure({ ...initialDashboardState, error: "The provider setting could not be saved." }))
      .toEqual({ message: "The provider setting could not be saved.", retry: true });
  });
  it("accepts a confirmed zero result and keeps provider setup available", () => {
    const snapshot = emptySnapshot();
    for (const provider of snapshot.providers) provider.error = null;
    const state = { ...initialDashboardState, snapshot, refreshing: false };
    expect(dashboardIsLoading(state)).toBe(false);
    expect(dashboardFailure(state)).toBeNull();
    for (const provider of snapshot.providers) provider.enabled = false;
    expect(dashboardFailure(state)).toBeNull();
  });
});
