import type { CloudPlan } from "../shared/desktop-api";
import { PROFILE_SITE } from "./profile-promotion";

/** The account page section that shows the plan and opens Stripe's billing page. */
export const PLAN_URL = `${PROFILE_SITE}/account#private-plan`;

/** The badge and one line on where the plan stands. */
export function planSummary(plan: CloudPlan): { label: string; tone: "success" | "warning"; detail: string } {
  const date = plan.periodEnd ? new Date(plan.periodEnd).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : null;
  if (plan.state === "lapsed")
    return { label: "Ended", tone: "warning", detail: `Your plan ended${date ? ` on ${date}` : ""}, so cloud save is paused. Your saved usage is still in your account.` };
  if (plan.pastDue)
    return { label: "Payment failed", tone: "warning", detail: "Your last payment didn't go through. Update your payment method so your profile stays private." };
  if (plan.cancelAtPeriodEnd)
    return { label: "Cancelled", tone: "warning", detail: `Your plan stays on until ${date ?? "the end of your paid year"}. After that, cloud save pauses unless you renew.` };
  return { label: "Active", tone: "success", detail: date ? `Renews on ${date}.` : "Your plan is on." };
}
