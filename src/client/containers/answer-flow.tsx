"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AnswerBody, Look, Ok, QuestionView } from "@/contract/api";
import { api, toApiError } from "@/client/api";
import { dropDraft, loadDraft, saveDraft, type Draft } from "@/client/drafts";
import { isInAppBrowser } from "@/client/in-app";
import { useRecorder } from "@/client/recorder";
import { copyText } from "@/client/share";
import { useScrollTop } from "@/client/use-scroll-top";
import { uploadRecording } from "@/client/upload";
import { MicBlockedScreen, RecordingScreen, ReviewScreen, type PickProps } from "@/ui/screens/answer";

interface Take {
  audio: Blob;
  durationMs: number;
  url: string;
}

/**
 * Pick, say why, save: the host's first answer and every spotlight turn. The answer is kept
 * on this device until the server has it, so a lost connection or a reload costs nothing.
 */
export function AnswerFlow({
  roundId,
  question,
  look,
  copyLink,
  onSaved,
  onStale,
  children,
}: {
  roundId: string;
  question: QuestionView;
  look: Look;
  /** What "Copy link" puts on the clipboard from inside a chat app. */
  copyLink: string;
  onSaved: () => void;
  /** The round moved on under us; the caller reloads and may say why. */
  onStale: (message: string) => void;
  children: (props: PickProps) => ReactNode;
}) {
  const [choice, setChoice] = useState<number | null>(null);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [take, setTake] = useState<Take | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [talking, setTalking] = useState(false);
  /** Said on the question screen after 11's "Copy link". */
  const [notice, setNotice] = useState<string | null>(null);
  const mediaId = useRef<string | undefined>(undefined);
  const restored = useRef(false);

  const draft = (changes: Partial<Draft>): Draft => ({
    roundId,
    questionId: question.id,
    choice,
    text: text || undefined,
    audio: take?.audio,
    durationMs: take?.durationMs,
    mediaId: mediaId.current,
    ...changes,
  });

  const recorder = useRecorder(({ audio, durationMs }) => {
    mediaId.current = undefined;
    setError(null);
    setTake({ audio, durationMs, url: URL.createObjectURL(audio) });
    void saveDraft(draft({ audio, durationMs, mediaId: undefined }));
  });

  useEffect(() => {
    let live = true;
    void loadDraft(roundId).then((saved) => {
      // Never overwrite something the player has already done on this screen.
      if (!live || restored.current || !saved || saved.questionId !== question.id) return;
      restored.current = true;
      setChoice(saved.choice);
      if (saved.text) {
        setText(saved.text);
        setTyping(true);
      }
      if (saved.audio) {
        mediaId.current = saved.mediaId;
        setTake({ audio: saved.audio, durationMs: saved.durationMs ?? 0, url: URL.createObjectURL(saved.audio) });
      }
    });
    return () => {
      live = false;
    };
  }, [roundId, question.id]);

  const url = take?.url;
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  async function send(input: { text: string } | { audio: Blob }) {
    if (choice === null) return setError("Pick one of the four first.");
    setBusy(true);
    setError(null);
    try {
      let body: AnswerBody;
      if ("audio" in input) {
        if (!mediaId.current) {
          mediaId.current = await uploadRecording(input.audio);
          await saveDraft(draft({ mediaId: mediaId.current }));
        }
        body = { questionId: question.id, choice, mediaId: mediaId.current };
      } else {
        body = { questionId: question.id, choice, text: input.text };
      }
      await api<Ok>(`/api/rounds/${roundId}/answer`, { method: "POST", body });
      await dropDraft(roundId);
      onSaved();
    } catch (cause) {
      const failure = toApiError(cause);
      if (["ALREADY_ANSWERED", "ROUND_CLOSED", "QUESTION_CHANGED"].includes(failure.code)) {
        await dropDraft(roundId);
        setTake(null);
        setChoice(null);
        onStale(failure.message);
      } else {
        // The server did not accept that upload, so send it again next time.
        if (failure.code === "BAD_AUDIO") mediaId.current = undefined;
        setError(failure.message);
      }
    } finally {
      setBusy(false);
    }
  }

  const record = () => {
    // A take with nothing picked could not be saved, so ask before the microphone opens.
    if (choice === null) return setError("Pick one of the four first.");
    restored.current = true;
    setError(null);
    setNotice(null);
    setTyping(false);
    void recorder.start();
  };

  useScrollTop(recorder.state === "recording" ? "recording" : recorder.state === "blocked" ? "blocked" : take ? "review" : "pick");

  if (recorder.state === "recording") {
    return <RecordingScreen look={look} elapsedMs={recorder.elapsedMs} onStop={recorder.stop} onBack={recorder.cancel} />;
  }
  if (recorder.state === "blocked") {
    return (
      <MicBlockedScreen
        look={look}
        inApp={isInAppBrowser(navigator.userAgent)}
        hasDraft={choice !== null || text !== ""}
        onCopy={() =>
          void copyText(copyLink).then((copied) => {
            if (!copied) return;
            recorder.unblock();
            setNotice("Link copied. Paste it in your browser");
          })
        }
        onRetry={() => {
          recorder.unblock();
          record();
        }}
        onType={() => {
          recorder.unblock();
          setTyping(true);
        }}
        onBack={recorder.unblock}
      />
    );
  }
  // An older draft can hold a take with no pick: show the options first and keep the take.
  if (take && choice !== null) {
    const discard = () => {
      mediaId.current = undefined;
      setTake(null);
      setError(null);
      setTalking(false);
      void saveDraft(draft({ audio: undefined, durationMs: undefined, mediaId: undefined }));
    };
    return (
      <ReviewScreen
        look={look}
        src={take.url}
        durationMs={take.durationMs}
        talking={talking}
        busy={busy}
        error={error}
        onTalking={setTalking}
        onUse={() => void send({ audio: take.audio })}
        onAgain={() => {
          discard();
          record();
        }}
        onBack={discard}
      />
    );
  }
  const pick: PickProps = {
    question,
    choice,
    typing,
    text,
    hint: recorder.problem ?? (recorder.state === "asking" ? "Allow the microphone to start recording." : null),
    error,
    notice,
    busy,
    onPick: (next) => {
      restored.current = true;
      setChoice(next);
      setError(null);
      void saveDraft(draft({ choice: next }));
    },
    onMic: record,
    onType: (next) => {
      setNotice(null);
      setTyping(next);
    },
    onText: (next) => {
      restored.current = true;
      setText(next);
      void saveDraft(draft({ text: next || undefined }));
    },
    onSaveText: () => {
      if (!text.trim()) return setError("Write a few words, or record them instead.");
      void send({ text: text.trim() });
    },
  };
  // As an element, so the handlers above are plainly event handlers and never run while rendering.
  return <Pick render={children} props={pick} />;
}

function Pick({ render, props }: { render: (props: PickProps) => ReactNode; props: PickProps }) {
  return render(props);
}
