import { Character } from "@/ui/characters/character";
import { Beam } from "@/ui/components/beam";
import { Wordmark } from "@/ui/components/bars";
import { ButtonLink, TextLink } from "@/ui/components/button";
import { Screen } from "@/ui/components/screen";
import { SpeechBubble } from "@/ui/components/stage";

/** 01. Three friends in the beam, heckling. */
export function LandingScreen() {
  return (
    <Screen>
      <header className="px-6 pt-6.5">
        <Wordmark />
      </header>
      {/* Everything in the scene hangs from the centre and the floor, so it holds together at any width. */}
      <div className="relative h-[clamp(280px,calc(100dvh-462px),384px)] shrink-0">
        <div className="absolute bottom-0 left-1/2 h-px w-px">
          <Beam floor={440} half={170} topHalf={30} strength={0.4} />
        </div>
        <Character colour="record" accessory="bun" mood="smug" size={96} className="absolute bottom-px left-[calc(50%-159px)]" />
        <Character colour="good" accessory="glasses" mood="shock" size={92} className="absolute bottom-[3px] left-[calc(50%+67px)]" />
        <Character colour="accent" accessory="tuft" mood="laugh" size={140} className="absolute bottom-px left-[calc(50%-70px)]" />
        <SpeechBubble className="absolute bottom-[162px] left-[max(16px,calc(50%-171px))]">No way she picks that</SpeechBubble>
        <SpeechBubble tail="right" className="absolute bottom-[192px] right-[max(16px,calc(50%-165px))] w-32">
          Watch me.
        </SpeechBubble>
      </div>
      <h1 className="mt-[52px] px-4 text-center short:mt-5 text-[clamp(2rem,10.3vw,2.5rem)]">
        Think you know
        <br />
        your friends?
      </h1>
      <p className="mx-auto mt-6.5 max-w-[330px] px-4 text-center text-15 font-semibold text-muted short:mt-3">
        One question a day. One friend on the spot. Guess before you hear them say it.
      </p>
      <div className="mt-auto flex flex-col px-6 pb-[13px] pt-8 short:pb-3 short:pt-4">
        <ButtonLink main href="/new">
          Start a group
        </ButtonLink>
        <p className="mt-5 text-center text-14 font-bold text-muted short:mt-3">Got a link from a friend? Just open it.</p>
        <TextLink href="/me/account" tone="muted" className="mt-1 text-14 underline underline-offset-2">
          Already playing? Sign in
        </TextLink>
      </div>
    </Screen>
  );
}
