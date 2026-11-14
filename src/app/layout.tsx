import type { Metadata } from "next";
import { Suspense } from "react";

import "@copilotkit/react-core/v2/styles.css";

import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Atelier CV",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body>
        {/* CopilotKit creates random ids while rendering: no static prerender. */}
        <Suspense fallback={null}>
          <Providers>{children}</Providers>
        </Suspense>
      </body>
    </html>
  );
}
