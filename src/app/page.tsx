import { cookies } from "next/headers";
import { Home } from "@/client/containers/home";
import { LandingScreen } from "@/ui/screens/landing";

export default async function HomePage() {
  // Only a browser with a sign-in cookie can have a group to jump to.
  const signedIn = (await cookies()).getAll().some((c) => c.name.startsWith("sb-"));
  return signedIn ? <Home /> : <LandingScreen />;
}
