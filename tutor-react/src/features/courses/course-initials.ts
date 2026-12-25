export function courseInitials(title: string): string {
  const words = title.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const [first = '', second] = words;
  const letters = second
    ? `${first[0] ?? ''}${second[0] ?? ''}`
    : first.slice(0, 2);
  return letters.toUpperCase();
}
