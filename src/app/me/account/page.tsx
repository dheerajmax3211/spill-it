import type { Metadata } from "next";
import { SaveAccount } from "@/client/containers/me";
import { isUuid } from "@/client/paths";

export const metadata: Metadata = { title: "Save my account · Spotlight" };

export default async function Page({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const { group } = await searchParams;
  return <SaveAccount groupId={isUuid(group) ? group : null} />;
}
