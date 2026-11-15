import { CATALOG_ID } from "./catalog-id";

/** A2UI versions the app catalog is declared for (architecture §4.7). */
const V09_VERSIONS = new Set(["v0.9", "0.9"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * A surface is accepted only when its `createSurface` names the app catalog
 * in v0.9. The renderer registers `basicCatalogV1` next to the app catalog, so
 * a v1.0 surface naming the basic catalog could otherwise render URL-loading or
 * action-sending components (finding #103).
 */
function isAllowedCreateSurface(operation: Record<string, unknown>): boolean {
  const create = operation.createSurface;
  if (!isRecord(create)) {
    return false;
  }
  const version = operation.version;
  const isV09 = version === undefined || (typeof version === "string" && V09_VERSIONS.has(version));
  return isV09 && create.catalogId === CATALOG_ID;
}

/**
 * Filters one `a2ui-surface` activity before rendering. A surface must carry a
 * `createSurface` for the app catalog in v0.9; any other catalog (notably the
 * basic v1.0 one) makes the whole activity unrenderable.
 */
export function isAllowedA2uiActivityContent(content: unknown): boolean {
  if (!isRecord(content)) {
    return false;
  }
  const operations = content.a2ui_operations;
  if (!Array.isArray(operations) || operations.length === 0) {
    return false;
  }
  const creates = operations.filter(
    (operation): operation is Record<string, unknown> =>
      isRecord(operation) && "createSurface" in operation,
  );
  return creates.length > 0 && creates.every(isAllowedCreateSurface);
}
