export const lenses = {
  shortage: "Below target",
  surplus: "Above target",
  inventory: "Total stock",
  highest: "Highest stock",
  lowest: "Lowest stock",
  unmarked: "Missing coordinates",
  uninspected: "Missing inspection date",
};
export type Lens = keyof typeof lenses;
export type Question = {
  view: Lens;
  region: string;
  target: number;
  limit: number;
};

export const validTarget = (n: number) =>
  Number.isInteger(n) && n >= 1 && n <= 2147483647;

// Only turn complete, understood questions into typed filters. The free text
// stays in this tab and cannot trigger commands or become a database query.
export function interpret(
  text: string,
  regions: string[],
  target: number,
): Question | null {
  let phrase = text
    .trim()
    .replace(/[?.]$/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
  let region = "";
  const suffix = phrase.match(/ in (.+)$/);
  if (suffix) {
    const matches = regions.filter((r) => r.toLowerCase() === suffix[1]);
    if (matches.length !== 1) return null;
    region = matches[0];
    phrase = phrase.slice(0, suffix.index);
  }
  phrase = phrase.replace(
    /^(?:show (?:me )?|list |find |what is |what's )(?:the )?/,
    "",
  );
  const answer = (view: Lens, limit = 50) => ({ view, region, target, limit });
  if (
    /^(?:(?:how many cartons|how much stock)(?: are there| is there| do we have)?|total (?:stock|cartons)|stock on hand|inventory)$/.test(
      phrase,
    )
  )
    return answer("inventory");
  phrase = phrase.replace(/^(?:which |how many )/, "");
  const extreme = phrase.match(
    /^(?:warehouse|site|depot) has (?:the )?(most|least) (?:cartons|stock)$/,
  );
  if (extreme) return answer(extreme[1] === "most" ? "highest" : "lowest", 1);
  const ranked = phrase.match(
    /^(top|bottom) (\d{1,2})(?: (?:warehouses|depots|sites))?(?: by (?:stock|cartons))?$/,
  );
  if (ranked) {
    const count = Number(ranked[2]);
    if (count < 1 || count > 50) return null;
    return answer(ranked[1] === "top" ? "highest" : "lowest", count);
  }
  phrase = phrase.replace(
    /^(?:warehouses|sites|depots) (?:are |with |have )?/,
    "",
  );
  const threshold = phrase.match(
    /^(below|under|less than|fewer than|over|above|more than) (\d{1,10})(?: cartons?)?$/,
  );
  if (threshold) {
    target = Number(threshold[2]);
    if (!validTarget(target)) return null;
    return answer(
      ["under", "below", "less than", "fewer than"].includes(threshold[1])
        ? "shortage"
        : "surplus",
    );
  }
  if (/^(?:missing|without|have no|no) coordinates$/.test(phrase))
    return answer("unmarked");
  if (/^(?:missing|without|have no|no) inspection dates?$/.test(phrase))
    return answer("uninspected");
  if (/^(?:low stock|below target|need stock|shortages)$/.test(phrase))
    return answer("shortage");
  return null;
}
