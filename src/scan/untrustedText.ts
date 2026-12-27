// Cleans text that comes from a scanned machine. Whoever runs that machine picks its banner and page title, so the
// text may hide characters or be very long. Cleaning does not make the words safe to obey: the system prompt tells
// the model to treat them as data, and the SDK's guards mark every tool result as data too.

const MAX_LENGTH = 200;

// Control characters, zero width characters, and the marks that change the direction of text.
const HIDDEN = /[\p{Cc}\p{Cf}]+/gu;

export function untrustedText(value: string | null | undefined, maxLength = MAX_LENGTH): string {
  const clean = (value ?? '').replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim();
  const letters = [...clean];
  return letters.length > maxLength ? `${letters.slice(0, maxLength).join('')}…` : clean;
}
