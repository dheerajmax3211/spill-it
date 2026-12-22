import type { Metadata } from "next";
import { EditBirthday } from "@/client/containers/me";
import { safePath } from "@/client/paths";

export const metadata: Metadata = { title: "My birthday · Spotlight" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <EditBirthday next={safePath(next, "/me")} />;
}
