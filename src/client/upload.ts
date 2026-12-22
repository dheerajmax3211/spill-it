import { LIMITS, type CompleteMediaResult, type CreateMediaBody, type CreateMediaResult } from "@/contract/api";
import { ApiError, api } from "./api";

/** Puts a recording where the server asked, then has it checked and converted. */
export async function uploadRecording(audio: Blob): Promise<string> {
  if (audio.size > LIMITS.maxAudioBytes) throw new ApiError("BAD_AUDIO", "That recording is too big. Try a shorter one.");
  const contentType = audio.type || "audio/webm";
  const body: CreateMediaBody = { contentType, bytes: audio.size };
  const { mediaId, uploadUrl } = await api<CreateMediaResult>("/api/media", { method: "POST", body });
  let response: Response;
  try {
    response = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: audio });
  } catch {
    throw new ApiError("OFFLINE", "The upload didn't get through. Your recording is safe here.");
  }
  if (!response.ok) throw new ApiError("SERVER", "The upload didn't get through. Your recording is safe here.", response.status);
  await api<CompleteMediaResult>(`/api/media/${mediaId}/complete`, { method: "POST" });
  return mediaId;
}
