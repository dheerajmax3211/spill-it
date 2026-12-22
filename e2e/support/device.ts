/**
 * What runs in the page before the app does. It stands in for the phone, never for the app:
 * a clock that agrees with the server's test clock, a share sheet that writes down what it was
 * given, and (WebKit only) a microphone. The app's own code, API and data are untouched.
 */
export interface DeviceOptions {
  /** How far this phone's clock is from real time, in ms. */
  shift: number;
  /** `files`: a phone's share sheet. `text`: one that takes no files. `none`: no share sheet. */
  share: "files" | "text" | "none";
  /** WebKit has no fake microphone, so a tone is played into a stream instead. */
  toneMic: boolean;
}

export interface QaWindow extends Window {
  qaShift: number;
  qaShareSheet: DeviceOptions["share"];
  qaMic: { asked: number; stream: MediaStream | null };
  /** Every play() call, and whether a tap was behind it. */
  qaPlays: { tapped: boolean }[];
  qaShare?: (data: { text?: string; files: { name: string; type: string; size: number; base64: string }[] }) => Promise<void>;
  qaViolation?: (what: string) => Promise<void>;
}

export function installDevice(options: DeviceOptions): void {
  const w = window as unknown as QaWindow;
  w.qaShift = options.shift;
  w.qaShareSheet = options.share;
  if (w.qaMic) return;
  const RealDate = Date;
  window.Date = new Proxy(RealDate, {
    construct: (target, args: unknown[], self) =>
      args.length ? Reflect.construct(target, args, target) : Reflect.construct(target, [RealDate.now() + w.qaShift], self === window.Date ? target : self),
    apply: () => new RealDate(RealDate.now() + w.qaShift).toString(),
    get: (target, key) => (key === "now" ? () => RealDate.now() + w.qaShift : Reflect.get(target, key)),
  });

  document.addEventListener("securitypolicyviolation", (e) => {
    void w.qaViolation?.(`${e.violatedDirective} blocked ${e.blockedURI || "inline"} at ${e.sourceFile ?? location.href}:${e.lineNumber}`);
  });

  w.qaPlays = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
    w.qaPlays.push({ tapped: navigator.userActivation?.isActive ?? true });
    return play.call(this);
  };

  w.qaMic = { asked: 0, stream: null };
  if (navigator.mediaDevices) {
    // On the prototype: WebKit can throw away and remake the mediaDevices object, and a patch on it.
    const real = MediaDevices.prototype.getUserMedia;
    MediaDevices.prototype.getUserMedia = async function (constraints) {
      w.qaMic.asked++;
      if (!options.toneMic) return (w.qaMic.stream = await real.call(this, constraints));
      const context = new AudioContext();
      await context.resume();
      const tone = context.createOscillator();
      const volume = context.createGain();
      const out = context.createMediaStreamDestination();
      tone.frequency.value = 330;
      volume.gain.value = 0.4;
      tone.connect(volume).connect(out);
      tone.start();
      return (w.qaMic.stream = out.stream);
    };
  }

  const share = async (data: ShareData) => {
    // Safari's rule: only straight from a tap.
    if (navigator.userActivation && !navigator.userActivation.isActive) throw new DOMException("Not from a tap", "NotAllowedError");
    const files = await Promise.all(
      (data.files ?? []).map(async (file) => {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        return { name: file.name, type: file.type, size: file.size, base64: btoa(binary) };
      }),
    );
    await w.qaShare?.({ text: data.text, files });
  };
  const canShare = (data?: ShareData) => !data?.files?.length || w.qaShareSheet === "files";
  for (const [key, value] of [["share", share], ["canShare", canShare]] as const) {
    Object.defineProperty(navigator, key, { get: () => (w.qaShareSheet === "none" ? undefined : value), configurable: true });
  }
}
