"use client";

import { viewerTheme } from "@copilotkit/a2ui-renderer";
import {
  createA2UIMessageRenderer,
  type ReactActivityMessageRenderer,
} from "@copilotkit/react-core/v2";
import type { ComponentProps } from "react";

import { catalog } from "./catalog";
import { isAllowedA2uiActivityContent } from "./surface-guard";

/**
 * The stock renderer builds its `A2UIProvider` with `[catalog, basicCatalogV1]`
 * and lets a surface select the basic catalog by id, so a v1.0 surface could
 * render `Image`, `Button`, etc. (finding #103). We keep the stock renderer but
 * refuse any activity that does not name the app catalog in v0.9.
 */
const baseRenderer = createA2UIMessageRenderer({ catalog, theme: viewerTheme });
const BaseRenderer = baseRenderer.render;

type BaseRendererProps = ComponentProps<typeof BaseRenderer>;

function GuardedActivityRenderer(props: BaseRendererProps) {
  if (!isAllowedA2uiActivityContent(props.content)) {
    return null;
  }
  return <BaseRenderer {...props} />;
}

/** Renderer handed to `CopilotKit` through `renderActivityMessages`. */
export const A2UI_ACTIVITY_RENDERER: ReactActivityMessageRenderer<unknown> = {
  activityType: baseRenderer.activityType,
  content: baseRenderer.content,
  render: GuardedActivityRenderer,
};
