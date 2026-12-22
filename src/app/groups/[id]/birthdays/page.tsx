import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GroupBirthdays } from "@/client/containers/birthdays";
import { isUuid } from "@/client/paths";

export const metadata: Metadata = { title: "Birthdays · Spotlight" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return <GroupBirthdays key={id} groupId={id} />;
}
