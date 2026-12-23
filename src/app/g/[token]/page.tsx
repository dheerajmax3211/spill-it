import type { Metadata } from "next";
import { GroupLink } from "@/client/containers/group-link";
import { getLinkPreview } from "@/server/link-preview";

type Props = { params: Promise<{ token: string }> };

/** What WhatsApp shows for the link. Never an answer. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const preview = await getLinkPreview((await params).token);
  const hidden = { index: false, follow: false };
  if (!preview) return { title: { absolute: "Spill It" }, robots: hidden };
  const { title, description, image, url } = preview;
  return {
    title: { absolute: title },
    description,
    robots: hidden,
    openGraph: { title, description, url, type: "website", siteName: "Spill It", images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function GroupLinkPage({ params }: Props) {
  const { token } = await params;
  return <GroupLink key={token} token={token} />;
}
