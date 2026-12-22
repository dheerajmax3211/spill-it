import type { Metadata } from "next";
import { Settings } from "@/client/containers/me";
import { isUuid } from "@/client/paths";

export const metadata: Metadata = { title: "Settings · Spotlight" };

export default async function Page({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const { group } = await searchParams;
  return <Settings groupId={isUuid(group) ? group : null} />;
}
