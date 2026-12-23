/** Short words for the mascot's bubble, one after the other, in place of what it was saying; from anywhere on the dashboard. Nothing happens where there is no mascot. */
export const SAY = "veri:say";
export function say(...words: string[]) {
  if (words.length) window.dispatchEvent(new CustomEvent(SAY, { detail: words }));
}
