import { PULL_REQUEST_SELECTORS } from "@selectors";

import type { Locator, Page } from "@playwright/test";

export default class ExtensionPage {
  readonly owners: Locator;
  readonly openBoxButton: Locator;
  readonly cancelButton: Locator;
  readonly submitButton: Locator;
  readonly reviewText: Locator;
  readonly submittedReview: Locator;

  constructor(
    private readonly page: Page,
    private readonly settingsUrl: string
  ) {
    this.owners = page.getByRole("list", { name: "Saved tokens" });
    this.openBoxButton = page.getByTestId(PULL_REQUEST_SELECTORS.openBoxButton);
    this.cancelButton = page.getByTestId(PULL_REQUEST_SELECTORS.cancelButton);
    this.submitButton = page.getByTestId(PULL_REQUEST_SELECTORS.submitButton);
    this.reviewText = page.getByTestId(PULL_REQUEST_SELECTORS.reviewText);
    this.submittedReview = page.getByTestId(
      PULL_REQUEST_SELECTORS.submittedReview
    );
  }

  saveToken = async (owner: string, token: string) => {
    await this.page.goto(this.settingsUrl);
    await this.page.getByLabel("Enter the repository owner").fill(owner);
    await this.page.getByLabel("Paste the token").fill(token);
    await this.page.getByRole("button", { name: "Save token" }).click();
  };
}
