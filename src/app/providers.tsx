"use client";

import { CopilotKit } from "@copilotkit/react-core/v2";

import { catalog } from "@/a2ui/catalog";
import { AppStoreProvider } from "@/state/hooks";

/**
 * Client providers: CopilotKit (A2UI catalog included) and the persisted app
 * store. The dev console and the inspector are explicitly disabled: no
 * CopilotKit telemetry or debug surface is allowed to reach the browser
 * (architecture §7.5, NFR4).
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <CopilotKit
      runtimeUrl="/api/copilotkit"
      useSingleEndpoint={false}
      showDevConsole={false}
      enableInspector={false}
      a2ui={{ catalog }}
    >
      <AppStoreProvider>{children}</AppStoreProvider>
    </CopilotKit>
  );
}
