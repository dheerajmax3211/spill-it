import type { Metadata } from "next";
import { EditCharacter } from "@/client/containers/me";
import { safePath } from "@/client/paths";

export const metadata: Metadata = { title: "My character · Spotlight" };

export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  return <EditCharacter from={safePath(from, "/me")} />;
}
