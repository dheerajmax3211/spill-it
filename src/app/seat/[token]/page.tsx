import type { Metadata } from "next";
import { ClaimSeat } from "@/client/containers/seat";

export const metadata: Metadata = { title: "Your seat · Spotlight", robots: { index: false, follow: false } };

export default async function SeatPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ClaimSeat token={token} />;
}
