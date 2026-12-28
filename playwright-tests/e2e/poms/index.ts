import { PULL_REQUEST_SELECTORS } from "@selectors";

import type { Locator, Page } from "@playwright/test";

export default class ExtensionPage {
  readonly owners: Locator;
  readonly turnedOffOwners: Locator;
  readonly classicTokenHeading: Locator;
  readonly classicTokenWarning: Locator;
  readonly classicTokenStatus: Locator;
  readonly addTokenButton: Locator;
  readonly errorNotice: Locator;
  readonly openBoxButton: Locator;
  readonly cancelButton: Locator;
  readonly submitButton: Locator;
  readonly reviewText: Locator;
  readonly submittedReview: Locator;

  constructor(
    private readonly page: Page,
    private readonly settingsUrl: string
  ) {
    const classicTokenTitle = "Outside collaborator, or can't get approval?";
    this.owners = page.getByRole("list", { name: "Saved tokens" });
    this.turnedOffOwners = page.getByRole("list", { name: "Turned off" });
    this.classicTokenHeading = page.getByRole("heading", {
      name: classicTokenTitle,
    });
    this.classicTokenWarning = page.getByText(
      "A classic token is much more powerful."
    );
    this.classicTokenStatus = page
      .getByRole("form", { name: classicTokenTitle })
      .getByRole("status");
    this.addTokenButton = page.getByRole("button", { name: "Add token" });
    this.errorNotice = page.getByRole("alert");
    this.openBoxButton = page.getByTestId(PULL_REQUEST_SELECTORS.openBoxButton);
    this.cancelButton = page.getByTestId(PULL_REQUEST_SELECTORS.cancelButton);
    this.submitButton = page.getByTestId(PULL_REQUEST_SELECTORS.submitButton);
    this.reviewText = page.getByTestId(PULL_REQUEST_SELECTORS.reviewText);
    this.submittedReview = page.getByTestId(
      PULL_REQUEST_SELECTORS.submittedReview
    );
  }

  openSettings = () => this.page.goto(this.settingsUrl);

  saveToken = async (owner: string, token: string) => {
    await this.openSettings();
    await this.page.getByLabel("Enter the repository owner").fill(owner);
    await this.page.getByLabel("Paste the token").fill(token);
    await this.page.getByRole("button", { name: "Save token" }).click();
  };

  openClassicTokenSteps = async () => {
    await this.openSettings();
    await this.classicTokenHeading.click();
  };

  saveClassicToken = async (token: string) => {
    await this.page.getByLabel("Paste the classic token").fill(token);
    await this.page.getByRole("button", { name: "Save classic token" }).click();
  };

  removeClassicToken = () =>
    this.page.getByRole("button", { name: "Remove the classic token" }).click();

  stopAsking = (owner: string) =>
    this.page
      .getByRole("button", { name: `Don't ask again for ${owner}` })
      .click();

  turnOff = (owner: string) =>
    this.page.getByRole("button", { name: `Turn off for ${owner}` }).click();

  turnOn = (owner: string) =>
    this.page.getByRole("button", { name: `Turn on for ${owner}` }).click();
}
