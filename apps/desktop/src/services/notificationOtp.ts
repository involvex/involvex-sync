/**
 * Desktop-only OTP extraction from a mirrored notification.
 * Codes are copied locally and must never enter clipboard history.
 */

const KEYWORD_CODE =
  /(?:code|otp|pin|passcode|verification(?:\s+code)?)\D{0,24}(\d(?:[-\s]?\d){3,7})/i;

const GROUPED_CODE = /(?<!\d)(\d{1,4}(?:[-\s]\d{1,4}){1,3})(?!\d)/g;

const PLAIN_CODE = /(?<!\d)(\d{4,8})(?!\d)/g;

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function isFourDigitYear(digits: string): boolean {
  return /^(?:19|20)\d{2}$/.test(digits);
}

function acceptCode(raw: string, allowYear = false): string | null {
  const digits = digitsOnly(raw);
  if (digits.length < 4 || digits.length > 8) return null;
  if (!allowYear && isFourDigitYear(digits)) return null;
  return digits;
}

/** Return a 4–8 digit code from title/body, or `null` when none is clear. */
export function extractNotificationCode(
  title: string,
  body: string,
): string | null {
  const text = `${title}\n${body}`;
  const keyword = text.match(KEYWORD_CODE);
  if (keyword?.[1]) {
    const fromKeyword = acceptCode(keyword[1], true);
    if (fromKeyword) return fromKeyword;
  }

  GROUPED_CODE.lastIndex = 0;
  let grouped = GROUPED_CODE.exec(text);
  while (grouped) {
    const accepted = acceptCode(grouped[1] ?? "");
    if (accepted && accepted.length >= 5) return accepted;
    grouped = GROUPED_CODE.exec(text);
  }

  PLAIN_CODE.lastIndex = 0;
  let plain = PLAIN_CODE.exec(text);
  while (plain) {
    const accepted = acceptCode(plain[1] ?? "");
    if (accepted) return accepted;
    plain = PLAIN_CODE.exec(text);
  }
  return null;
}
