import type { Metadata } from "next";
import { NewGroup } from "@/client/containers/new-group";

export const metadata: Metadata = { title: "Start a group" };

export default function NewGroupPage() {
  return <NewGroup />;
}
