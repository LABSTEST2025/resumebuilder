import localFont from "next/font/local";

/**
 * Source Serif 4, the only CV font (UX §8.2). The files are committed under
 * `public/fonts` so the server PDF can embed the very same bytes as a data URI
 * (architecture §2 "Police CV"); `next/font/local` self-hosts them for the
 * preview and no request ever leaves the origin (NFR4).
 */
export const cvDocumentFont = localFont({
  src: [
    {
      path: "../../../public/fonts/source-serif-4-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../../public/fonts/source-serif-4-latin-600-normal.woff2",
      weight: "600",
      style: "normal",
    },
  ],
  variable: "--font-cv",
  display: "swap",
  fallback: ["Georgia", "serif"],
});
