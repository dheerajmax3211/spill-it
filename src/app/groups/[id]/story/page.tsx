import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GroupStory } from "@/client/containers/story";
import { isUuid } from "@/client/paths";

export const metadata: Metadata = { title: "The story · Spotlight" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return <GroupStory key={id} groupId={id} />;
}
