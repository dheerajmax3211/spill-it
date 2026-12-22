export type ShareOutcome = "shared" | "opened" | "cancelled";

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

function openWhatsApp(text: string, sameTab = false): ShareOutcome {
  const url = whatsappUrl(text);
  if (sameTab) location.assign(url);
  else window.open(url, "_blank", "noopener,noreferrer");
  return "opened";
}

const cancelled = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

/**
 * Sends text through the share sheet, or WhatsApp where there is none. Call it straight from
 * a tap, with anything it needs already loaded: Safari refuses a share after a wait.
 */
export async function shareText(text: string): Promise<ShareOutcome> {
  if (!navigator.share) return openWhatsApp(text);
  try {
    await navigator.share({ text });
    return "shared";
  } catch (error) {
    if (cancelled(error)) return "cancelled";
    // The tap has been used up, so a new window could be blocked.
    return openWhatsApp(text, true);
  }
}

/** The result card with its words; where files can't be shared, the words and link alone. */
export async function shareCard(text: string, file: File | null): Promise<ShareOutcome> {
  const data = file ? { files: [file], text } : null;
  if (!data || !navigator.share || !navigator.canShare?.(data)) return openWhatsApp(text);
  try {
    await navigator.share(data);
    return "shared";
  } catch (error) {
    if (cancelled(error)) return "cancelled";
    return openWhatsApp(text, true);
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
