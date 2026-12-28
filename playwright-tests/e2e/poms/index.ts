import { PULL_REQUEST_SELECTORS } from "@selectors";

import type { Locator, Page } from "@playwright/test";

export default class ExtensionPage {
  readonly owners: Locator;
  readonly saveButton: Locator;
  readonly saveStatus: Locator;
  readonly classicTokenWarning: Locator;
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
    this.saveButton = page.getByRole("button", { name: "Save token" });
    this.saveStatus = page.getByRole("status");
    this.classicTokenWarning = page.getByText(
      "A classic token is much more powerful."
    );
    this.openBoxButton = page.getByTestId(PULL_REQUEST_SELECTORS.openBoxButton);
    this.cancelButton = page.getByTestId(PULL_REQUEST_SELECTORS.cancelButton);
    this.submitButton = page.getByTestId(PULL_REQUEST_SELECTORS.submitButton);
    this.reviewText = page.getByTestId(PULL_REQUEST_SELECTORS.reviewText);
    this.submittedReview = page.getByTestId(
      PULL_REQUEST_SELECTORS.submittedReview
    );
  }

  fillToken = async (owner: string, token: string) => {
    await this.page.goto(this.settingsUrl);
    await this.page.getByLabel("Enter the repository owner").fill(owner);
    await this.page.getByLabel("Paste the token").fill(token);
  };

  saveToken = async (owner: string, token: string) => {
    await this.fillToken(owner, token);
    await this.saveButton.click();
  };
}
