import {
  NOTICE_SELECTORS,
  PULL_REQUEST_SELECTORS,
  SETTINGS_SELECTORS,
} from "@selectors";

import type { Locator, Page } from "@playwright/test";

export default class ExtensionPage {
  readonly owners: Locator;
  readonly ownerItems: Locator;
  readonly turnedOffOwners: Locator;
  readonly savedTokensStatus: Locator;
  readonly noTokensMessage: Locator;
  readonly ownerField: Locator;
  readonly fineGrainedTokenOption: Locator;
  readonly classicTokenWarning: Locator;
  readonly classicTokenStatus: Locator;
  readonly repositoryLink: Locator;
  readonly notice: Locator;
  readonly addTokenButton: Locator;
  readonly openBoxButton: Locator;
  readonly cancelButton: Locator;
  readonly submitButton: Locator;
  readonly reviewText: Locator;
  readonly submittedReview: Locator;

  constructor(
    private readonly page: Page,
    readonly settingsUrl: string
  ) {
    this.owners = page.getByTestId(SETTINGS_SELECTORS.savedTokensList);
    this.ownerItems = page.getByTestId(SETTINGS_SELECTORS.savedTokenItem);
    this.turnedOffOwners = page.getByTestId(
      SETTINGS_SELECTORS.turnedOffOwnersList
    );
    this.savedTokensStatus = page.getByTestId(
      SETTINGS_SELECTORS.savedTokensStatus
    );
    this.noTokensMessage = page.getByTestId(SETTINGS_SELECTORS.noTokensMessage);
    this.ownerField = page.getByTestId(SETTINGS_SELECTORS.ownerField);
    this.fineGrainedTokenOption = page.getByTestId(
      SETTINGS_SELECTORS.fineGrainedTokenOption
    );
    this.classicTokenWarning = page.getByTestId(
      SETTINGS_SELECTORS.classicTokenWarning
    );
    this.classicTokenStatus = page.getByTestId(
      SETTINGS_SELECTORS.classicTokenStatus
    );
    this.repositoryLink = page.getByTestId(SETTINGS_SELECTORS.repositoryLink);
    this.notice = page.getByTestId(NOTICE_SELECTORS.notice);
    this.addTokenButton = page.getByTestId(NOTICE_SELECTORS.addTokenButton);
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
    await this.ownerField.fill(owner);
    await this.page.getByTestId(SETTINGS_SELECTORS.tokenField).fill(token);
    await this.page.getByTestId(SETTINGS_SELECTORS.saveTokenButton).click();
  };

  chooseClassicToken = () =>
    this.page.getByTestId(SETTINGS_SELECTORS.classicTokenOption).check();

  saveClassicToken = async (token: string) => {
    await this.page
      .getByTestId(SETTINGS_SELECTORS.classicTokenField)
      .fill(token);
    await this.page
      .getByTestId(SETTINGS_SELECTORS.saveClassicTokenButton)
      .click();
  };

  removeClassicToken = () =>
    this.page.getByTestId(SETTINGS_SELECTORS.removeClassicTokenButton).click();

  stopAsking = () =>
    this.page.getByTestId(NOTICE_SELECTORS.dontAskAgainButton).click();

  openSettingsFromNotice = () =>
    this.page.getByTestId(NOTICE_SELECTORS.openSettingsButton).click();

  turnOff = () => this.page.getByTestId(NOTICE_SELECTORS.turnOffButton).click();

  turnOn = () =>
    this.page.getByTestId(SETTINGS_SELECTORS.turnOnOwnerButton).click();
}
