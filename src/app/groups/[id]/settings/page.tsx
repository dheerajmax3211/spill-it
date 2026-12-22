import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GroupSettings } from "@/client/containers/group-settings";
import { isUuid } from "@/client/paths";

export const metadata: Metadata = { title: "Group settings · Spotlight" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return <GroupSettings key={id} groupId={id} />;
}
