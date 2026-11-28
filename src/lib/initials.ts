/**
 * Up to two initials for an avatar: from the name when there is one ("Alex
 * Morgan" → "AM"), otherwise the first letter of the email.
 */
export function initialsOf(name: string | null | undefined, email: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  const first = (email ?? "").trim()[0];
  return first ? first.toUpperCase() : "?";
}
