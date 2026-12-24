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
          page.getByRole("button", { name: /voice/i }),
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
          page.getByRole("button", { name: /voice/i }),
        ).toBeVisible();
      }

      await expect(
        page.getByRole("button", { name: "Wicket Alerts" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Audio Commentary" }),
      ).toBeVisible();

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
