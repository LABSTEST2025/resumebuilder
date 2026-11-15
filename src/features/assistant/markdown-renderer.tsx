"use client";

import { CopilotChatAssistantMessage } from "@copilotkit/react-core/v2";
import type { ComponentProps } from "react";

type MarkdownRendererProps = ComponentProps<typeof CopilotChatAssistantMessage.MarkdownRenderer>;

/**
 * Assistant markdown never needs to load an image. Returning `null` for every
 * `<img>` keeps a model- or offer-injected `![](https://attacker…)` from
 * exfiltrating CV data with no user click (finding #111).
 */
function HiddenImage() {
  return null;
}

/**
 * Hardened markdown renderer for assistant messages (finding #111):
 * - every image is dropped (`components.img`), including raw-HTML images;
 * - raw HTML is not converted to nodes (`allowDangerousHtml: false`), so an
 *   injected `<img src=…>` is rendered as nothing.
 *
 * The CSP added in `next.config.ts` is the second layer: even if this renderer
 * regressed, `img-src 'self' data: blob:` blocks a remote beacon.
 */
export function SafeMarkdownRenderer({
  components,
  remarkRehypeOptions,
  ...props
}: MarkdownRendererProps) {
  return (
    <CopilotChatAssistantMessage.MarkdownRenderer
      {...props}
      components={{ ...components, img: HiddenImage }}
      remarkRehypeOptions={{ ...remarkRehypeOptions, allowDangerousHtml: false }}
    />
  );
}
