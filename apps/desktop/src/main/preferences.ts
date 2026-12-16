import { app } from "electron";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sanitizeLimitOrder, sanitizeTrayLimits } from "../shared/capacity-model";
import {
  BACKGROUND_DEFAULT_GENERATION,
  DEFAULT_BACKGROUND_IMAGE,
  isBackgroundImagePreference,
  rollForwardBackgroundDefault,
  sanitizeBackgroundImage,
  type DesktopPreferences
} from "../shared/desktop-api";
import { cloneUsageAlertPreferences, sanitizeUsageAlertPreferences } from "../shared/usage-alerts";

type ProfileState = "missing" | "private" | "public" | "hidden";

interface StoredPreferences extends DesktopPreferences {
  analyticsInstallationId: string;
  backgroundDefaultGeneration: string;
  /** The last profile state seen for the signed-in account, to notice it being published. */
  lastProfile: { accountId: string; state: ProfileState } | null;
}

function defaultPreferences(): StoredPreferences {
  return {
    backgroundImage: DEFAULT_BACKGROUND_IMAGE,
    customBackgroundName: null,
    launchAtLogin: true,
    minimizeToTray: true,
    providerEnabled: {},
    limitOrder: [],
    trayLimits: {},
    usageAlerts: {},
    anonymousAnalytics: true,
    analyticsInstallationId: randomUUID(),
    backgroundDefaultGeneration: BACKGROUND_DEFAULT_GENERATION,
    lastProfile: null
  };
}

export class PreferenceStore {
  private values: StoredPreferences;
  private readonly filePath: string;

  constructor() {
    this.filePath = path.join(app.getPath("userData"), "desktop-preferences.json");
    const loaded = this.readStored();
    this.values = loaded.values;
    if (loaded.persist) this.persist();
    this.applyLoginItemSetting(this.values.launchAtLogin);
  }

  get(): DesktopPreferences {
    return {
      backgroundImage: this.values.backgroundImage,
      customBackgroundName: this.values.customBackgroundName,
      launchAtLogin: this.values.launchAtLogin,
      minimizeToTray: this.values.minimizeToTray,
      anonymousAnalytics: this.values.anonymousAnalytics,
      providerEnabled: { ...this.values.providerEnabled },
      limitOrder: [...this.values.limitOrder],
      trayLimits: { ...this.values.trayLimits },
      usageAlerts: cloneUsageAlertPreferences(this.values.usageAlerts)
    };
  }

  getAnalyticsInstallationId(): string {
    return this.values.analyticsInstallationId;
  }

  /** Saves the account's current profile state and returns the one it replaces, if known. */
  recordProfileState(accountId: string, state: ProfileState): ProfileState | null {
    const previous = this.values.lastProfile?.accountId === accountId ? this.values.lastProfile.state : null;
    if (previous !== state) {
      this.values = { ...this.values, lastProfile: { accountId, state } };
      this.persist();
    }
    return previous;
  }

  update(patch: Partial<DesktopPreferences>): DesktopPreferences {
    const next = { ...this.values };
    if (isBackgroundImagePreference(patch.backgroundImage)) {
      next.backgroundImage = patch.backgroundImage;
    }
    if (patch.customBackgroundName === null || typeof patch.customBackgroundName === 'string') {
      next.customBackgroundName = patch.customBackgroundName;
    }
    if (typeof patch.launchAtLogin === "boolean") next.launchAtLogin = patch.launchAtLogin;
    if (typeof patch.minimizeToTray === "boolean") next.minimizeToTray = patch.minimizeToTray;
    if (typeof patch.anonymousAnalytics === "boolean") next.anonymousAnalytics = patch.anonymousAnalytics;
    if (patch.providerEnabled && typeof patch.providerEnabled === "object") {
      next.providerEnabled = Object.fromEntries(Object.entries(patch.providerEnabled).filter(
        ([providerID, enabled]) => /^[a-z0-9-]{1,64}$/u.test(providerID) && typeof enabled === "boolean"
      ));
    }
    if (Array.isArray(patch.limitOrder)) {
      next.limitOrder = sanitizeLimitOrder(patch.limitOrder);
    }
    if (patch.trayLimits && typeof patch.trayLimits === "object") {
      next.trayLimits = sanitizeTrayLimits(patch.trayLimits);
    }
    if (patch.usageAlerts && typeof patch.usageAlerts === "object") {
      next.usageAlerts = sanitizeUsageAlertPreferences(patch.usageAlerts);
    }
    this.values = next;
    this.persist();
    this.applyLoginItemSetting(next.launchAtLogin);
    return this.get();
  }

  private persist(): void {
    writeFileSync(this.filePath, `${JSON.stringify(this.values, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  }

  private readStored(): { values: StoredPreferences; persist: boolean } {
    const defaults = defaultPreferences();
    if (!existsSync(this.filePath)) return { values: defaults, persist: false };
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as Partial<StoredPreferences>;
      const providerEnabled = parsed.providerEnabled && typeof parsed.providerEnabled === "object"
        ? Object.fromEntries(Object.entries(parsed.providerEnabled).filter(([providerID, enabled]) => (
            /^[a-z0-9-]{1,64}$/u.test(providerID) && typeof enabled === "boolean"
          )))
        : {};
      const rolled = rollForwardBackgroundDefault(
        sanitizeBackgroundImage(parsed.backgroundImage),
        parsed.backgroundDefaultGeneration
      );
      return {
        values: {
          backgroundImage: rolled.backgroundImage,
          customBackgroundName: typeof parsed.customBackgroundName === "string" ? parsed.customBackgroundName : null,
          launchAtLogin: typeof parsed.launchAtLogin === "boolean" ? parsed.launchAtLogin : defaults.launchAtLogin,
          minimizeToTray: typeof parsed.minimizeToTray === "boolean" ? parsed.minimizeToTray : defaults.minimizeToTray,
          // Installs from before the toggle moved to Settings stored `null` for "not asked yet".
          anonymousAnalytics: typeof parsed.anonymousAnalytics === "boolean"
            ? parsed.anonymousAnalytics : defaults.anonymousAnalytics,
          analyticsInstallationId: typeof parsed.analyticsInstallationId === "string"
            && /^[0-9a-f-]{36}$/iu.test(parsed.analyticsInstallationId)
            ? parsed.analyticsInstallationId : defaults.analyticsInstallationId,
          providerEnabled,
          limitOrder: sanitizeLimitOrder(parsed.limitOrder),
          trayLimits: sanitizeTrayLimits(parsed.trayLimits),
          usageAlerts: sanitizeUsageAlertPreferences(parsed.usageAlerts),
          backgroundDefaultGeneration: rolled.appliedGeneration,
          lastProfile: isLastProfile(parsed.lastProfile) ? parsed.lastProfile : null
        },
        persist: rolled.changed
      };
    } catch {
      return { values: defaults, persist: false };
    }
  }

  private applyLoginItemSetting(openAtLogin: boolean): void {
    // Development runs would register the bare Electron executable at login.
    if (!app.isPackaged || process.env.USAGEATLAS_SMOKE_TEST === "1") return;
    if (process.platform === "win32") {
      const executableName = path.basename(process.execPath);
      const squirrelStub = path.resolve(path.dirname(process.execPath), "..", executableName);
      app.setLoginItemSettings({ openAtLogin, path: squirrelStub });
      return;
    }
    app.setLoginItemSettings({ openAtLogin });
  }
}

function isLastProfile(value: unknown): value is StoredPreferences["lastProfile"] & object {
  return Boolean(value) && typeof value === "object"
    && typeof (value as { accountId?: unknown }).accountId === "string"
    && ["missing", "private", "public", "hidden"].includes((value as { state?: unknown }).state as string);
}
