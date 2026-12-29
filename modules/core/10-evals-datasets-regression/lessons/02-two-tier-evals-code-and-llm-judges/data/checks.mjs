/** What code can check about a letter. Each check returns true if the letter is fine. */
export const checks = {
  order_number: ({ order, letter }) => {
    const numbers = letter.replaceAll(/https?:\S+/g, "").match(/\b\d{4}\b/g) ?? [];
    return numbers.length > 0 && numbers.every((number) => number === String(order));
  },
  link: ({ order, letter }) => {
    const links = letter.match(/https?:\/\/[^\s]*[^\s.,)]/g) ?? [];
    return links.length === 1 && links[0] === `https://shop.example/r/${order}`;
  },
  lamps: ({ lamps, letter }) => [...letter.matchAll(/\b(\d+) lamps?\b/g)].every(([, number]) => Number(number) === lamps),
  no_empty_field: ({ letter }) => !/[[\]{}]/.test(letter),
  length: ({ letter }) => letter.split(/\s+/).length <= 80,
};
export const failed_checks = (one) => Object.entries(checks).filter(([, ok]) => !ok(one)).map(([name]) => name);
