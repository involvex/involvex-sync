import { MAX_SPEAK_TEXT_CHARS } from "@involvex/protocol";
import * as Speech from "expo-speech";

/** Speak inbound text on the phone. Stops any utterance already in progress. */
export function speakOnPhone(text: string): boolean {
  const trimmed = text.trim().slice(0, MAX_SPEAK_TEXT_CHARS);
  if (!trimmed) return false;
  void Speech.stop();
  Speech.speak(trimmed);
  return true;
}
