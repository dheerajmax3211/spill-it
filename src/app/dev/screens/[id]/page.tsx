import { notFound } from "next/navigation";
import { SCREEN_IDS, type ScreenId } from "../ids";
import { GalleryScreen } from "../gallery";

export default async function GalleryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(SCREEN_IDS as readonly string[]).includes(id)) notFound();
  return <GalleryScreen id={id as ScreenId} />;
}
