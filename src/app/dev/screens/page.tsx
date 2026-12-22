import Link from "next/link";
import { SCREEN_IDS } from "./ids";

export default function GalleryIndex() {
  return (
    <main className="app-column px-6 py-8">
      <h1 className="text-30">Screens and states</h1>
      <ul className="mt-4 flex flex-col">
        {SCREEN_IDS.map((id) => (
          <li key={id}>
            <Link href={`/dev/screens/${id}`} className="flex min-h-11 items-center text-15 font-bold text-accent">
              {id}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
