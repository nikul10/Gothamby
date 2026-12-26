import { it, expect } from "vitest";
import { after, prompts } from "./model";
it("keeps submissions and returns in the open queue until verified or cancelled", () => {
  for (const operation of Object.keys(prompts) as (keyof typeof prompts)[])
    expect(after(operation)).toBe(
      ["Verify", "Cancel"].includes(operation) ? "closed" : "open",
    );
});
