import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WEB_URL = process.env["WEB_URL"] ?? "http://localhost:3000";

for (const viewport of [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test.describe(`Krikbuzz Live M7 + Bonus (${viewport.name})`, () => {
    test("renders cleanly with zero errors, zero overflow, and passing axe-core wcag2a/aa", async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      const server5xx: string[] = [];

      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("response", (res) => {
        if (res.status() >= 500) {
          server5xx.push(`${res.status()} ${res.url()}`);
        }
      });

      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await page.goto(WEB_URL, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1500);

      await expect(page.getByText("KRIKBUZZ")).toBeVisible();
      await expect(page.locator("[aria-live='polite']:visible").first()).toBeVisible();

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow).toBe(false);

      const axeResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      const severe = axeResults.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious",
      );
      if (severe.length > 0) {
        console.log(
          `[${viewport.name}] axe violations:`,
          JSON.stringify(
            severe.map((v) => ({
              id: v.id,
              impact: v.impact,
              help: v.help,
              nodes: v.nodes.slice(0, 3).map((n) => ({
                target: n.target,
                summary: n.failureSummary,
              })),
            })),
            null,
            2,
          ),
        );
      }
      expect(severe).toEqual([]);

      await page.keyboard.press("Tab");
      const focusedTag = await page.evaluate(
        () => document.activeElement?.tagName ?? "",
      );
      expect(["BUTTON", "A", "INPUT"]).toContain(focusedTag);

      if (viewport.name === "desktop") {
        await page.getByRole("tab", { name: /Fan Chat/i }).click();
        await page.waitForTimeout(200);
        await page.getByRole("tab", { name: /Ask AI/i }).click();
        await page.waitForTimeout(200);
        await expect(
          page.getByRole("button", { name: "Toggle voice input" }),
        ).toBeVisible();
      } else {
        for (const label of ["Predict", "Fan Chat", "Ask AI"]) {
          await page
            .getByRole("navigation", { name: "Primary navigation" })
            .getByRole("button", { name: label })
            .click();
          await page.waitForTimeout(200);
          const tabOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          );
          expect(tabOverflow).toBe(false);
        }
        await expect(
          page.getByRole("button", { name: "Toggle voice input" }),
        ).toBeVisible();
      }

      await expect(
        page.getByRole("button", { name: "Wicket Alerts" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Sound Effects" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Audio Commentary" }),
      ).toHaveCount(0);

      expect(pageErrors).toEqual([]);
      expect(server5xx).toEqual([]);
    });

    test("supports offline PWA shell reload", async ({
      page,
      context,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await page.goto(WEB_URL, { waitUntil: "networkidle" });
      await page.evaluate(async () => {
        if ("serviceWorker" in navigator) {
          await navigator.serviceWorker.ready;
        }
      });
      await context.setOffline(true);
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.getByText("KRIKBUZZ")).toBeVisible();
      await context.setOffline(false);
    });
  });
}

test("completes live UI signup, prediction, fan chat, and grounded Ask AI with zero errors", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const server5xx: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("response", (res) => {
    if (res.status() >= 500) {
      server5xx.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(WEB_URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);

  await expect(
    page.locator("[aria-label='Live ball-by-ball feed']:visible").first(),
  ).toBeVisible();

  await page.getByRole("button", { name: "Sign In" }).click();
  await page.getByRole("button", { name: "Sign Up" }).click();
  const uniqueEmail = `e2e-ui-${Date.now()}@krikbuzz.live`;
  await page.locator("#auth-name-input").fill("UI E2E Fan");
  await page.locator("#auth-email-input").fill(uniqueEmail);
  await page.locator("#auth-password-input").fill("E2ePass!234");
  await page.getByRole("button", { name: /Create Account/i }).click();
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible({
    timeout: 10000,
  });

  const openOverButtons = page
    .locator("[aria-label='Select over']:visible button");
  const overCount = await openOverButtons.count();
  for (let i = overCount - 1; i >= 0; i -= 1) {
    const btn = openOverButtons.nth(i);
    await btn.click();
    const lockBtn = page.getByRole("button", { name: /Lock Pick for Over/i });
    if (await lockBtn.isVisible().catch(() => false)) {
      if (await lockBtn.isEnabled()) {
        await lockBtn.click();
        await expect(
          page.getByText(/Locked (0-5|6-10|11+) (runs )?for Over/i).first(),
        ).toBeVisible({ timeout: 8000 });
        break;
      }
    }
  }

  await page.getByRole("tab", { name: /Fan Chat/i }).click();
  const marker = `Cracking cover drive ${Date.now()}`;
  await page.locator("input[name='chatMessage']:visible").fill(marker);
  await page.locator("button:visible", { hasText: "Send" }).first().click();
  await expect(page.locator("p:visible", { hasText: marker }).first()).toBeVisible({
    timeout: 8000,
  });

  await page.getByRole("tab", { name: /Ask AI/i }).click();
  const askPromise = page.waitForResponse(
    (res) => res.url().includes("/ask") && res.request().method() === "POST",
  );
  await page
    .locator("button:visible", { hasText: "Who is the top scorer?" })
    .first()
    .click();
  const askRes = await askPromise;
  expect(askRes.status()).toBe(200);
  const askBody = (await askRes.json()) as { answer: string };
  expect(askBody.answer.length).toBeGreaterThan(0);
  expect(askBody.answer.toLowerCase()).not.toContain("not available");
  await expect(page.locator(".card-rise:visible").first()).toBeVisible({
    timeout: 12000,
  });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(server5xx).toEqual([]);
});
