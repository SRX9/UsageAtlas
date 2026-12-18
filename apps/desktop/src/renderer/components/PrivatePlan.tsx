import { Button, Chip } from "@heroui/react";
import { useId } from "react";
import type { CloudPlan } from "../../shared/desktop-api";
import { planSummary } from "../private-plan";

const FEATURES = [
  "Make your profile private or public anytime in profile settings",
  "A private profile stays off public pages and the leaderboard",
  "Cloud save and restore on every computer"
];

/** The private plan, for accounts that have one. Billing happens on the website. */
export function PrivatePlanCard({ onManage, plan }: { onManage(): void; plan: CloudPlan }): React.JSX.Element {
  const titleId = useId();
  const summary = planSummary(plan);
  return (
    <section aria-labelledby={titleId} className="rounded-xl border border-separator px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium" id={titleId}>Private plan</h3>
        <Chip color={summary.tone} size="sm" variant="soft">{summary.label}</Chip>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted">{summary.detail}</p>
      {plan.state === "active" ? (
        <ul aria-label="Included" className="mt-3 space-y-1.5 text-xs">
          {FEATURES.map((feature) => (
            <li className="flex items-start gap-2" key={feature}>
              <svg aria-hidden="true" className="mt-px size-3.5 shrink-0 text-success" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 16 16">
                <path d="m3.5 8.5 3 3 6-7" />
              </svg>
              {feature}
            </li>
          ))}
        </ul>
      ) : null}
      <Button className="mt-3" onPress={onManage} size="sm" variant="outline">
        {plan.state === "active" ? "Manage plan" : "Renew or go public"}
      </Button>
      <p className="mt-2 text-xs text-muted">
        {plan.state === "active"
          ? "Opens usageatlas.com, where you can update your payment method, see invoices, or cancel."
          : "Opens usageatlas.com. Renew the plan, or make your profile public to save again."}
      </p>
    </section>
  );
}
