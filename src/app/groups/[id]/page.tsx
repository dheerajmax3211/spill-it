import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GroupToday } from "@/client/containers/group-today";
import { isUuid } from "@/client/paths";

export const metadata: Metadata = { title: "Today · Spotlight" };

export default async function TodayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const [{ id }, { setup }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  return <GroupToday key={id} groupId={id} setup={setup === "group" || setup === "answer" || setup === "invite" ? setup : null} />;
}
