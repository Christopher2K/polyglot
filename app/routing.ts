import { signal } from "nsh";

/** Primary workspace tabs. */
export type Tab = "live" | "appearance" | "settings";

export const activeTab = signal<Tab>("live");

export function switchTab(tab: Tab) {
  activeTab.set(tab);
}
