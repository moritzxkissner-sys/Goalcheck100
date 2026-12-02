import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import type { FollowUpTask } from "../../lib/follow-ups";

const member = "00000000-0000-4000-8000-000000000001";
test.use({ actionTimeout: 10000 });
let script = "";
let css = "";
test.beforeAll(async () => {
  const bundle = await build({
    absWorkingDir: process.cwd(),
    stdin: {
      resolveDir: process.cwd(),
      loader: "tsx",
      contents: `import React from "react"; import {createRoot} from "react-dom/client"; import Calendar from "./components/follow-up-calendar"; createRoot(document.getElementById("root")).render(<Calendar ownerName="Steven Prell"/>);`,
    },
    bundle: true,
    write: false,
    outfile: "bws-fixture.js",
    loader: { ".css": "local-css" },
    define: { "process.env.NODE_ENV": '"development"' },
  });
  script = bundle.outputFiles.find((file) => file.path.endsWith(".js"))!.text;
  css = bundle.outputFiles.find((file) => file.path.endsWith(".css"))!.text;
});

function appointment(id: string, offer_bws: number | null): FollowUpTask {
  return {
    id,
    owner_id: member,
    assigned_to: member,
    title: "Follow-up",
    customer_name: id,
    customer_email: null,
    customer_phone: null,
    offer_subject: "Rechtsschutz",
    start_time: "2026-11-04T08:00:00Z",
    end_time: "2026-11-04T08:30:00Z",
    status: "pending",
    appointment_type: "follow_up",
    notes: "",
    created_at: "",
    updated_at: "",
    offer_bws,
    realized_bws: null,
  };
}
async function fixture(page: Page, initial: FollowUpTask[]) {
  let tasks = structuredClone(initial);
  const patches: Record<string, unknown>[] = [];
  await page.clock.setFixedTime(new Date("2026-11-04T11:00:00Z"));
  await page.route("http://bws.test/fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div></body></html>',
    }),
  );
  await page.route("**/api/follow-ups**", async (route) => {
    const request = route.request();
    const id = new URL(request.url()).pathname.split("/").at(-1);
    if (request.method() === "PATCH") {
      const input = request.postDataJSON();
      patches.push(input);
      tasks = tasks.map((task) =>
        task.id === id ? { ...task, ...input } : task,
      );
      return route.fulfill({
        json: { task: tasks.find((task) => task.id === id) },
      });
    }
    if (request.method() === "DELETE") {
      tasks = tasks.filter((task) => task.id !== id);
      return route.fulfill({ json: { ok: true } });
    }
    if (request.method() === "POST") {
      const task = { ...appointment("Neu", null), ...request.postDataJSON() };
      tasks.push(task);
      return route.fulfill({ json: { task } });
    }
    return route.fulfill({
      json: {
        tasks,
        currentUserId: member,
        canAssign: true,
        members: [{ id: member, full_name: "Test Mitglied" }],
      },
    });
  });
  const mount = async () => {
    await page.goto("http://bws.test/fixture");
    await page.addStyleTag({
      content: `*{box-sizing:border-box}body{margin:0;padding:12px;background:#09121e;font-family:Arial,sans-serif}button,input,select,textarea{font:inherit}${css}`,
    });
    await page.addScriptTag({ content: script });
    await expect(page.getByTestId("calendar-possible-bws")).not.toHaveText("…");
  };
  await mount();
  return { mount, patches, tasks: () => tasks };
}
const dialog = (page: Page) => page.getByRole("dialog");
async function open(page: Page, name = "Zielkundin") {
  await page
    .getByRole("group", { name: `Termin ${name}`, exact: true })
    .getByRole("button")
    .first()
    .click();
  await expect(dialog(page)).toBeVisible();
}
async function save(page: Page) {
  await dialog(page)
    .getByRole("button", { name: "Speichern", exact: true })
    .click();
  await expect(dialog(page)).toHaveCount(0);
}
async function totals(page: Page, possible: string, realized: string) {
  await expect(page.getByTestId("calendar-possible-bws")).toHaveText(possible);
  await expect(page.getByTestId("calendar-realized-bws")).toHaveText(realized);
}

test("card completion transfers offer BWS once with a minimal payload", async ({
  page,
}, testInfo) => {
  const mock = await fixture(page, [
    appointment("Zielkundin", 1500),
    appointment("Andere Kundin", 3500),
  ]);
  await totals(page, "5.000,00", "0,00");
  const card = page.getByRole("group", {
    name: "Termin Zielkundin",
    exact: true,
  });
  const complete = card.getByRole("button", {
    name: "Angebot abgeschlossen",
    exact: true,
  });
  await card.scrollIntoViewIfNeeded();
  if (testInfo.project.name === "desktop") {
    await expect(complete).toHaveCSS("opacity", "0");
    await complete.focus();
    await expect(complete).toHaveCSS("opacity", "1");
    await card.hover();
  }
  await expect(complete).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: `artifacts/calendar-quick-complete-${testInfo.project.name}.png`,
  });
  await expect(complete).toHaveCSS("opacity", "1");
  await complete.click();
  await totals(page, "3.500,00", "1.500,00");
  expect(mock.patches).toEqual([{ status: "completed", realized_bws: 1500 }]);
  expect(mock.tasks()[0]).toMatchObject({
    offer_bws: 1500,
    realized_bws: 1500,
    status: "completed",
  });
  await expect(
    card.getByRole("button", { name: "Angebot abgeschlossen", exact: true }),
  ).toHaveCount(0);
  await mock.mount();
  await totals(page, "3.500,00", "1.500,00");
});

test("failed quick completion preserves task and can retry a zero-value offer", async ({
  page,
}) => {
  const mock = await fixture(page, [appointment("Zielkundin", null)]);
  await totals(page, "0,00", "0,00");
  const fail = async (route: import("@playwright/test").Route) =>
    route.fulfill({ status: 403, json: { error: "Abschluss nicht erlaubt." } });
  await page.route("**/api/follow-ups/Zielkundin", fail);
  const card = page.getByRole("group", {
    name: "Termin Zielkundin",
    exact: true,
  });
  const complete = card.getByRole("button", {
    name: "Angebot abgeschlossen",
    exact: true,
  });
  await complete.focus();
  await complete.click();
  await expect(
    page.getByText("Abschluss nicht erlaubt.", { exact: true }),
  ).toBeVisible();
  expect(mock.tasks()[0]).toMatchObject({
    status: "pending",
    offer_bws: null,
    realized_bws: null,
  });
  await expect(complete).toBeEnabled();
  await page.unroute("**/api/follow-ups/Zielkundin", fail);
  await complete.click();
  await totals(page, "0,00", "0,00");
  expect(mock.patches).toEqual([{ status: "completed", realized_bws: 0 }]);
  expect(mock.tasks()[0]).toMatchObject({
    status: "completed",
    offer_bws: null,
    realized_bws: 0,
  });
});

for (const amount of [1500, 1200, 0]) {
  test(`1500 offer completed with ${amount} persists once and reopening restores 5000 potential`, async ({
    page,
  }) => {
    const other = {
      ...appointment("Andere Kundin", 3500),
      appointment_type: "phone" as const,
      start_time: "2026-11-05T08:00:00Z",
      end_time: "2026-11-05T08:30:00Z",
    };
    const mock = await fixture(page, [
      appointment("Zielkundin", 1500),
      other,
      appointment("Legacy", null),
    ]);
    await totals(page, "5.000,00", "0,00");
    await open(page);
    await expect(
      dialog(page).getByLabel("Angebotswert BWS (optional)", { exact: true }),
    ).toHaveValue("1500");
    await dialog(page)
      .getByRole("combobox", { name: "Status", exact: true })
      .selectOption("completed");
    const actual = dialog(page).getByLabel("Tatsächlich realisierte BWS", {
      exact: false,
    });
    await expect(actual).toHaveValue("1500");
    await actual.fill(String(amount));
    await save(page);
    const formatted = new Intl.NumberFormat("de-DE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
    await totals(page, "3.500,00", formatted);
    expect(mock.tasks()[0]).toMatchObject({
      offer_bws: 1500,
      realized_bws: amount,
      status: "completed",
    });
    await mock.mount();
    await totals(page, "3.500,00", formatted);
    await page.getByRole("button", { name: "Telefon", exact: true }).click();
    await expect(page.getByText("Zielkundin", { exact: true })).toHaveCount(0);
    await totals(page, "3.500,00", formatted);
    await page.getByRole("button", { name: "Alle", exact: true }).click();
    await open(page);
    await expect(dialog(page).getByLabel(/Angebotswert BWS/)).toHaveAttribute(
      "readonly",
      "",
    );
    await save(page);
    await totals(page, "3.500,00", formatted);
    expect(mock.tasks()).toHaveLength(3);
    await open(page);
    await dialog(page)
      .getByRole("combobox", { name: "Status", exact: true })
      .selectOption("pending");
    await save(page);
    await totals(page, "5.000,00", "0,00");
    expect(mock.tasks()[0]).toMatchObject({
      offer_bws: 1500,
      realized_bws: null,
      status: "pending",
    });
    await mock.mount();
    await totals(page, "5.000,00", "0,00");
  });
}

test("editing offer and actual BWS, moving and deleting update totals and retain readable compact cards", async ({
  page,
}, testInfo) => {
  const mock = await fixture(page, [
    appointment("Zielkundin", 1500),
    {
      ...appointment("Weitere Kundin", 3500),
      start_time: "2026-11-04T08:10:00Z",
      end_time: "2026-11-04T08:40:00Z",
    },
  ]);
  await expect(
    page.getByRole("heading", { name: "Hey Steven,", exact: true }),
  ).toBeVisible();
  await open(page);
  await dialog(page)
    .getByLabel("Angebotswert BWS (optional)", { exact: true })
    .fill("1.250,50");
  await save(page);
  await totals(page, "4.750,50", "0,00");
  await open(page);
  await dialog(page)
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("completed");
  await dialog(page)
    .getByLabel("Tatsächlich realisierte BWS", { exact: false })
    .fill("1.200,50");
  await save(page);
  await open(page);
  await dialog(page)
    .getByLabel("Tatsächlich realisierte BWS", { exact: false })
    .fill("900");
  await save(page);
  await totals(page, "3.500,00", "900,00");
  await open(page);
  await dialog(page)
    .getByRole("group", { name: /Beginn/ })
    .getByLabel("Datum")
    .fill("2026-11-11");
  await dialog(page)
    .getByRole("group", { name: /Ende/ })
    .getByLabel("Datum")
    .fill("2026-11-11");
  await save(page);
  // Saving a moved appointment follows it into its new week.
  await totals(page, "0,00", "900,00");
  await page
    .getByRole("region", { name: "Follow-up-Kalender", exact: true })
    .getByRole("button", { name: "Vorheriger Zeitraum" })
    .click();
  await totals(page, "3.500,00", "0,00");
  await page
    .getByRole("region", { name: "Follow-up-Kalender", exact: true })
    .getByRole("button", { name: "Nächster Zeitraum" })
    .click();
  await totals(page, "0,00", "900,00");
  await open(page);
  page.once("dialog", (prompt) => prompt.accept());
  await dialog(page)
    .getByRole("button", { name: "Löschen", exact: true })
    .click();
  await expect(dialog(page)).toHaveCount(0);
  await totals(page, "0,00", "0,00");
  expect(mock.tasks()).toHaveLength(1);
  await page
    .getByRole("region", { name: "Follow-up-Kalender", exact: true })
    .getByRole("button", { name: "Vorheriger Zeitraum" })
    .click();
  const card = page.getByRole("group", {
    name: "Termin Weitere Kundin",
    exact: true,
  });
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  expect(
    await card.evaluate(
      (node) =>
        node.scrollWidth <= node.clientWidth &&
        node.scrollHeight <= node.clientHeight,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `artifacts/follow-up-bws-${testInfo.project.name}.png`,
    fullPage: true,
  });
});
