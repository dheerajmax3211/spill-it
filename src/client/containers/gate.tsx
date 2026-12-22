"use client";

import type { ReactNode } from "react";
import type { Resource } from "@/client/use-resource";
import { ErrorScreen, LoadingScreen, NotFoundScreen, OfflineScreen, SignedOutScreen } from "@/ui/components/states";

const GONE = new Set(["UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND"]);

/**
 * True when a first load failed for any reason but "you have no seat". A page that has something
 * to show a visitor must not show it then: it does not know that this is a visitor.
 */
export const couldNotTell = ({ data, error }: Pick<Resource<unknown>, "data" | "error">): boolean => !data && !!error && error.code !== "UNAUTHENTICATED";

/**
 * Loading, offline, signed out, gone and broken, in one place. A failed refresh keeps what
 * is already on screen, unless the server says this viewer may no longer see it.
 */
export function Gate<T>({
  resource,
  footer,
  notFound,
  children,
}: {
  resource: Resource<T>;
  footer?: ReactNode;
  notFound?: { title: string; message: string };
  children: (data: T) => ReactNode;
}) {
  const { data, error, loading, reload } = resource;
  if (data && !(error && GONE.has(error.code))) return children(data);
  if (loading || !error) return <LoadingScreen footer={footer} />;
  if (error.code === "UNAUTHENTICATED") return <SignedOutScreen />;
  if (error.code === "NOT_FOUND" || error.code === "FORBIDDEN") return <NotFoundScreen {...notFound} />;
  if (error.code === "OFFLINE") return <OfflineScreen onRetry={reload} footer={footer} />;
  return <ErrorScreen message={error.message} onRetry={reload} footer={footer} />;
}
