// @vitest-environment jsdom
import { fireEvent, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { Review } from "./Review";
import { api } from "../api";
import type { Book } from "../agency";

vi.mock("../api", () => ({ api: vi.fn() }));

it("retains the publisher note but clears approval after a data change", async () => {
  const totals = {
    assigned: 4,
    verified: 2,
    first_pass: 1,
    late: 0,
    cancelled: 0,
    open: 2,
    overdue: 0,
    returned: 1,
    blocked: 1,
    median_minutes: 45,
  };
  const at = "2026-12-26T12:00:00Z";
  const daily = Array.from({ length: 7 }, (_, i) => ({
    until: new Date(Date.parse(at) - (6 - i) * 86400000).toISOString(),
    assigned: i === 0 ? 4 : 0,
    verified: i === 6 ? 2 : 0,
  }));
  let watermark = 3;
  vi.mocked(api).mockImplementation(async (url) =>
    url.endsWith("/reports")
      ? []
      : {
          snapshot: {
            current: totals,
            previous: totals,
            daily,
            at,
            days: 7,
            watermark,
          },
          page: 1,
          items: [],
          total: 0,
          token: "token" + watermark,
        },
  );
  const client = new QueryClient();
  const book: Book = {
    member: "publisher",
    items: [],
    owners: [],
    custodians: [],
    partial: false,
    watermark,
    categories: [],
    desks: [],
    families: [],
  };
  const view = () => (
    <QueryClientProvider client={client}>
      <Review
        book={{ ...book, watermark }}
        publisher
        back={() => {}}
        refresh={() => {}}
        inspect={() => null}
      />
    </QueryClientProvider>
  );
  const ui = render(view());
  try {
    const input = await ui.findByLabelText("Review note");
    const confirm = ui.getByRole("checkbox") as HTMLInputElement;
    const save = ui.getByRole("button", {
      name: "Save report",
    }) as HTMLButtonElement;
    fireEvent.change(input, { target: { value: "Check outstanding work" } });
    fireEvent.click(confirm);
    expect(save.disabled).toBe(false);
    watermark++;
    ui.rerender(view());
    await waitFor(() => expect(client.isFetching()).toBe(0));
    await waitFor(() => expect(confirm.checked).toBe(false));
    expect(ui.getByDisplayValue("Check outstanding work")).toBe(input);
    expect(save.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(save.disabled).toBe(false);
    fireEvent.change(input, { target: { value: "Revised" } });
    expect(save.disabled).toBe(true);
    const range = ui.getByRole("slider");
    fireEvent.change(range, { target: { value: "0" } });
    expect(range.getAttribute("aria-valuetext")).toContain(
      "assigned 4, verified 0",
    );
  } finally {
    ui.unmount();
    client.clear();
  }
});
