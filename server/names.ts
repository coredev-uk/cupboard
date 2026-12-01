/**
 * The key two names share when they are the same food: lower case, single spaces, no punctuation,
 * each word singular ("Chicken Thighs" and "chicken thigh" match; so do "tomatoes" and "tomato").
 * Only ever compared with other keys, so the crude singular only has to be consistent.
 */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(singular)
    .join(" ");
}

function singular(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("oes")) return word.slice(0, -2);
  if (word.endsWith("ss") || word.endsWith("us")) return word;
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
}

/** True when a staple preference ("salt", "olive oil") covers this item name ("sea salt"). */
export function coveredByStaple(name: string, staples: string[]): boolean {
  const key = ` ${nameKey(name)} `;
  return staples.some((staple) => {
    const stapleKey = nameKey(staple);
    return stapleKey.length > 0 && key.includes(` ${stapleKey} `);
  });
}
