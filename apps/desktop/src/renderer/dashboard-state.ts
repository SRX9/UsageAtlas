import type { DashboardState } from "../shared/desktop-api";
import { snapshotHasCachedUsage } from "../shared/cached-snapshot";
import { retryCannotFix } from "./provider-connection";

export const initialDashboardState: DashboardState = {
  revision: -1, snapshot: null, refreshing: true, progress: null, error: null
};

export interface DashboardFailure {
  message: string;
  /** Trying again can help. When false, every tool waits on a step in Settings → Sources or on an update. */
  retry: boolean;
}

export function latestDashboardState(current: DashboardState, incoming: DashboardState): DashboardState {
  return incoming.revision > current.revision ? incoming : current;
}

export function dashboardIsLoading(state: DashboardState): boolean {
  return state.refreshing && (!state.snapshot || !snapshotHasCachedUsage(state.snapshot));
}

export function dashboardFailure(state: DashboardState): DashboardFailure | null {
  if (state.error) return { message: state.error, retry: true };
  if (state.refreshing || !state.snapshot || snapshotHasCachedUsage(state.snapshot)) return null;
  const enabled = state.snapshot.providers.filter(provider => provider.enabled);
  if (enabled.length === 0) return null;
  const allFailed = enabled.every(provider => provider.error &&
    (!provider.analytics || provider.analytics.status === "unavailable"));
  if (!allFailed) return null;
  if (enabled.every(provider => retryCannotFix(provider.error))) {
    const [only] = enabled;
    return {
      message: enabled.length === 1 && only
        ? `UsageAtlas can't read ${only.name} on this computer yet. Settings → Sources shows why.`
        : "UsageAtlas can't read any of your tools on this computer yet. Settings → Sources shows why for each one.",
      retry: false
    };
  }
  return { message: "Usage could not be loaded. Check your connection and try again.", retry: true };
}
