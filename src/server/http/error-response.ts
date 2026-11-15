import "server-only";

/** Error body shared by every JSON route (architecture §4.4, §7.2). */
export type ErrorBody = { error: { code: string } };

/** Builds the `{ error: { code } }` response every route returns. */
export function errorResponse(code: string, status: number): Response {
  const body: ErrorBody = { error: { code } };
  return Response.json(body, { status });
}
