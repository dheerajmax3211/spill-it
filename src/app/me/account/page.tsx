import type { Metadata } from "next";
import { SaveAccount, type GoogleReturn } from "@/client/containers/me";
import { isUuid } from "@/client/paths";

export const metadata: Metadata = { title: "Save my account · Spotlight" };

const RETURNS: readonly string[] = ["done", "none", "taken", "cancelled", "failed"] satisfies GoogleReturn[];

export default async function Page({ searchParams }: { searchParams: Promise<{ group?: string; google?: string }> }) {
  const { group, google } = await searchParams;
  const returned = google && RETURNS.includes(google) ? (google as GoogleReturn) : null;
  return <SaveAccount groupId={isUuid(group) ? group : null} returned={returned} />;
}
