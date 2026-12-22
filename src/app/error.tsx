"use client";

import { ErrorScreen } from "@/ui/components/states";

export default function RouteError({ reset }: { reset: () => void }) {
  return <ErrorScreen message="Something went wrong on our side. Try again." onRetry={reset} />;
}
