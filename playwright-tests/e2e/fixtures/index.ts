import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { test } from "@playwright/test";

import ExtensionPage from "@poms";
import { launchWithExtension } from "@utils";

interface Fixtures {
  extensionPage: ExtensionPage;
}

export default test.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern -- Playwright needs a pattern here.
  context: async ({}, use) => {
    const directory = await mkdtemp(join(tmpdir(), "pending-review-keeper-"));
    const context = await launchWithExtension(directory);
    await use(context);
    await context.close();
    await rm(directory, { recursive: true, force: true });
  },

  extensionPage: async ({ context, page }, use) => {
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    await use(
      new ExtensionPage(page, new URL("options.html", worker.url()).href)
    );
  },
});
