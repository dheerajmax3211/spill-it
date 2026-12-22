/** The browsers inside chat apps, which forget people and often block the microphone. */
export function isInAppBrowser(userAgent: string): boolean {
  if (/WhatsApp|Instagram|FBAN|FBAV|FB_IAB|Messenger|Line\/|MicroMessenger|Snapchat|Twitter|LinkedInApp/i.test(userAgent)) return true;
  // Android web views say "wv"; iOS ones leave out "Safari".
  if (/Android.*; wv\)/.test(userAgent)) return true;
  return /iPhone|iPad|iPod/.test(userAgent) && /AppleWebKit/.test(userAgent) && !/Safari\//.test(userAgent);
}
