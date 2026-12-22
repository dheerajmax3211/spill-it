import type { Metadata } from "next";
import { MyRecordings } from "@/client/containers/me";
import { isUuid } from "@/client/paths";

export const metadata: Metadata = { title: "My recordings · Spotlight" };

export default async function Page({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const { group } = await searchParams;
  return <MyRecordings groupId={isUuid(group) ? group : null} />;
}
