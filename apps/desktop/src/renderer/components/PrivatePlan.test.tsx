import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CloudPlan } from "../../shared/desktop-api";
import { PLAN_URL, planSummary } from "../private-plan";
import { PrivatePlanCard } from "./PrivatePlan";

const plan: CloudPlan = { state: "active", periodEnd: "2027-12-17T10:00:00.000Z", cancelAtPeriodEnd: false, pastDue: false };
const date = new Date(plan.periodEnd!).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
const render = (value: CloudPlan) => renderToStaticMarkup(<PrivatePlanCard onManage={vi.fn()} plan={value} />);

describe("private plan", () => {
  it("says where the plan stands", () => {
    expect(planSummary(plan)).toEqual({ label: "Active", tone: "success", detail: `Renews on ${date}.` });
    expect(planSummary({ ...plan, cancelAtPeriodEnd: true })).toMatchObject({ label: "Cancelled", tone: "warning", detail: expect.stringContaining(`until ${date}`) });
    expect(planSummary({ ...plan, pastDue: true, cancelAtPeriodEnd: true })).toMatchObject({ label: "Payment failed", tone: "warning" });
    expect(planSummary({ ...plan, state: "lapsed" })).toMatchObject({ label: "Ended", detail: expect.stringContaining("cloud save is paused") });
    expect(planSummary({ ...plan, periodEnd: null }).detail).toBe("Your plan is on.");
  });

  it("lists what an active plan includes and opens the website to manage it", () => {
    const html = render(plan);

    expect(html).toContain("Private plan");
    expect(html).toContain("Active");
    expect(html).toContain("off public pages and the leaderboard");
    expect(html).toContain("Cloud save and restore on every computer");
    expect(html).toContain("Manage plan");
    expect(PLAN_URL).toBe("https://usageatlas.com/account#private-plan");
  });

  it("offers to renew an ended plan instead of listing features", () => {
    const html = render({ ...plan, state: "lapsed" });

    expect(html).toContain("Ended");
    expect(html).toContain("Renew or go public");
    expect(html).not.toContain("Cloud save and restore on every computer");
    expect(html).not.toContain("Manage plan");
  });
});
