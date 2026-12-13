/** What the three pages share: the repository's address, and small pieces of markup. */
import { createRoot } from "react-dom/client";
import type { ReactNode } from "react";
import plans from "virtual:plans";
import { planUrl, STATE_NAME } from "./roadmap.ts";

/** The code repository on GitHub. Plans and documents are linked from here. */
export const REPO = "https://github.com/facetcounter/nntp2";

/** Draws `node` in the element with this id, if the page has one. */
export function mount(id: string, node: ReactNode): void {
  const element = document.getElementById(id);
  if (element !== null) createRoot(element).render(node);
}

/** The start and end of a public key, as the app shows one. */
export function shortKey(publicKey: string): string {
  return `${publicKey.slice(0, 8)}…${publicKey.slice(-4)}`;
}

/** Text with `backticks` shown as code. */
export function Ticks({ text }: { text: string }) {
  return <>{text.split("`").map((part, i) => (i % 2 === 1 ? <code key={i}>{part}</code> : part))}</>;
}

/**
 * Points every link that has `data-plan` at that plan's file, and says after
 * it whether the plan is built, ready or an idea. The pages then never state
 * how far a plan has got: the folder it is in does.
 */
export function markPlans(): void {
  for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-plan]")) {
    const plan = plans.find((p) => p.name === link.dataset["plan"]);
    if (plan === undefined) continue;
    link.href = planUrl(REPO, plan);
    const badge = document.createElement("span");
    badge.className = `badge ${plan.state}`;
    badge.textContent = STATE_NAME[plan.state];
    link.after(badge);
  }
}
