import type { ReactNode } from "react";
import { BackBar } from "@/ui/components/bars";
import { Screen } from "@/ui/components/screen";

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Screen>
      <BackBar href="/" />
      <article className="flex flex-col gap-3 px-6 pb-d40 pt-4 text-16 text-text [&_h2]:mt-4 [&_h2]:text-22 [&_ul]:list-disc [&_ul]:pl-d20">
        <h1 className="text-32">{title}</h1>
        <p className="rounded-card border-hair border-accent bg-surface px-4 py-3 text-14 font-bold text-accent">Draft. Needs legal review before launch.</p>
        {children}
      </article>
    </Screen>
  );
}

export function PrivacyScreen() {
  return (
    <Page title="Privacy">
      <p>Spotlight is a daily voice guessing game for friend groups. You must be 18 or older to play.</p>
      <h2>What we keep</h2>
      <ul>
        <li>The name and character you choose, and your birthday (day and month only) if you add it.</li>
        <li>Your groups, your guesses, and your answers, including voice recordings.</li>
        <li>Your email, only if you add one to save your seat. If you use Google for that, Google sends us your email address, name and picture. We use only the address.</li>
        <li>Simple counts of what happens in the game, such as a link being opened. We use no third-party trackers or ads.</li>
      </ul>
      <h2>Who can hear you</h2>
      <ul>
        <li>Daily answers can be heard only by members of that group, and only after the reveal.</li>
        <li>The host&rsquo;s very first answer can be heard by anyone who has the group link, after they guess.</li>
      </ul>
      <h2>Your choices</h2>
      <ul>
        <li>Delete any of your recordings at any time. The group&rsquo;s story then shows &ldquo;Removed&rdquo;.</li>
        <li>Leaving a group keeps your past answers. You can delete your own first; the host can remove any answer.</li>
        <li>Deleting your account removes your name, birthday and recordings. Your past guesses become anonymous.</li>
        <li>Report a clip to hide it from yourself at once and flag it to the host, who can remove it for everyone.</li>
      </ul>
      <h2>Gift requests</h2>
      <p>If you ask us to make a gift, we record who asked and for whom. The request is shown to no member, and you message us on WhatsApp yourself.</p>
    </Page>
  );
}

export function TermsScreen() {
  return (
    <Page title="Terms">
      <p>By playing Spotlight you agree to these terms.</p>
      <h2>Who can play</h2>
      <p>Adults only: you must be 18 or older.</p>
      <h2>Be a good friend</h2>
      <ul>
        <li>Record only your own voice, or voices you have permission to share.</li>
        <li>Nothing hateful, threatening, sexual or meant to humiliate.</li>
        <li>Send your group link only to people you want in the group.</li>
      </ul>
      <h2>Your content</h2>
      <p>Your answers stay yours. You let us store them and play them to your group so the game can work. We may remove anything that breaks these terms.</p>
      <h2>The service</h2>
      <p>Spotlight is an early version and may change, pause or stop. The daily game is free. Nothing is charged inside the app.</p>
    </Page>
  );
}
