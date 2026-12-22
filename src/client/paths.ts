/** A `from` or `next` value from the address bar, only if it stays inside the app. */
export function safePath(value: string | string[] | undefined, fallback: string): string {
  return typeof value === "string" && /^\/(?![/\\])[^\\]*$/.test(value) ? value : fallback;
}

export const isUuid = (value: string | string[] | undefined): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
