"use client";

import {
  CopilotKit,
  type CopilotKitProps,
  type ReactActivityMessageRenderer,
} from "@copilotkit/react-core/v2";

import { catalog } from "@/a2ui/catalog";
import { A2UI_ACTIVITY_RENDERER } from "@/a2ui/guarded-renderer";
import { AppStoreProvider } from "@/state/hooks";

/**
 * Stable renderer list (finding #112): `CopilotKit` wraps this prop in
 * `useStableArrayProp`, which warns and recomputes the renderer list whenever
 * the array identity changes. A module constant keeps one identity for the
 * lifetime of the page.
 */
export const ACTIVITY_RENDERERS: ReactActivityMessageRenderer<unknown>[] = [
  A2UI_ACTIVITY_RENDERER,
];

/**
 * Provider configuration, exported so the regression test can assert it (the
 * package entry imports CSS that Vitest cannot load, so tests replace
 * `CopilotKit` with a recorder). The dev console and the inspector are
 * explicitly disabled: no CopilotKit telemetry or debug surface is allowed to
 * reach the browser (architecture §7.5, NFR4).
 *
 * Deliberately no `generativeUI`: the A2UI markdown transport would render a
 * column-0 ```a2ui fence from assistant text as a card, which would let model
 * text forge a `ProposalCard` (findings #127, #130, #133, #136, #138, #140).
 * Cards come from tool results only, through `renderActivityMessages`.
 */
export const COPILOT_PROVIDER_PROPS = {
  runtimeUrl: "/api/copilotkit",
  useSingleEndpoint: false,
  showDevConsole: false,
  enableInspector: false,
  a2ui: { catalog },
  renderActivityMessages: ACTIVITY_RENDERERS,
} satisfies Omit<CopilotKitProps, "children">;

/** Client providers: CopilotKit (A2UI catalog included) and the persisted app store. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <CopilotKit {...COPILOT_PROVIDER_PROPS}>
      <AppStoreProvider>{children}</AppStoreProvider>
    </CopilotKit>
  );
}
