import { faker } from "@faker-js/faker";
import { expect } from "@playwright/test";

import { LOGIN, REPOSITORY_URL, ROUTES } from "@constants";
import test from "@fixtures";
import {
  buildClassicToken,
  buildPullRequest,
  buildReview,
  buildToken,
  clickToolbarIcon,
  closeOtherPages,
  mockClassicTokenCheck,
  mockPendingReview,
  mockTokenCheck,
  sendUpdateEvent,
  updateFromOlderVersion,
  trackRequestedOwners,
  waitForPendingReviewAnswer,
} from "@utils";

test.describe("Review body", () => {
  test("should open the settings after it's installed", async ({
    context,
    extensionPage,
  }) => {
    await expect
      .poll(() => context.pages().map(page => page.url()))
      .toContain(extensionPage.settingsUrl);
  });

  test("should open the settings from the toolbar icon", async ({
    context,
    extensionPage,
    page,
  }) => {
    await test.step("1: Leave the settings", async () => {
      await extensionPage.openSettings();
      await closeOtherPages(context, page);
      await page.goto(ROUTES.pullRequest(buildPullRequest()));
      await expect(extensionPage.openBoxButton).toBeVisible();
    });

    await test.step("2: Click the icon and see the settings in a new tab", async () => {
      const newPage = context.waitForEvent("page");
      await clickToolbarIcon(context);
      await expect(await newPage).toHaveURL(extensionPage.settingsUrl);
    });
  });

  test("should open the repository from the settings", async ({
    context,
    extensionPage,
  }) => {
    await extensionPage.openSettings();
    const newPage = context.waitForEvent("page");
    await extensionPage.repositoryLink.click();
    await expect(await newPage).toHaveURL(REPOSITORY_URL);
  });

  test("should fill in the saved body and submit it", async ({
    context,
    extensionPage,
    page,
  }) => {
    const pullRequest = buildPullRequest();
    const token = buildToken();
    const review = buildReview();
    const updatedReview = { ...review, body: buildReview().body };
    const nextReview = buildReview();
    const editedText = faker.lorem.sentence();

    await test.step("1: Save a token for the owner", async () => {
      await mockTokenCheck(context, pullRequest);
      await extensionPage.saveToken(pullRequest.owner, token);
      await expect(extensionPage.owners).toContainText(
        pullRequest.owner.toLowerCase()
      );
    });

    await test.step("2: Open the box and see the saved body", async () => {
      await mockPendingReview(context, token, review);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(review.body);
    });

    await test.step("3: See the new body after it changes", async () => {
      await mockPendingReview(context, token, updatedReview);
      await extensionPage.cancelButton.click();
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(updatedReview.body);
    });

    await test.step("4: Submit the review with that body", async () => {
      await extensionPage.submitButton.click();
      await expect(extensionPage.submittedReview).toHaveText(
        updatedReview.body
      );
    });

    await test.step("5: Edit the next review's body and submit the edited text", async () => {
      await mockPendingReview(context, token, nextReview);
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(nextReview.body);
      await extensionPage.reviewText.fill(editedText);
      await extensionPage.submitButton.click();
      await expect(extensionPage.submittedReview).toHaveText(editedText);
    });
  });

  test("should show the loading notice only when GitHub is slow", async ({
    context,
    extensionPage,
    page,
  }) => {
    const pullRequest = buildPullRequest();
    const token = buildToken();
    const review = buildReview();
    const slowReview = buildReview();

    await test.step("1: Save a token for the owner", async () => {
      await mockTokenCheck(context, pullRequest);
      await extensionPage.saveToken(pullRequest.owner, token);
      await expect(extensionPage.owners).toContainText(
        pullRequest.owner.toLowerCase()
      );
    });

    await test.step("2: See the saved body after a usual wait, without a notice", async () => {
      await mockPendingReview(context, token, review, 1_000);
      await page.goto(ROUTES.pullRequest(pullRequest));
      let hasShownNotice = false;
      extensionPage.notice.waitFor().then(
        () => (hasShownNotice = true),
        () => {}
      );
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(review.body);
      expect(hasShownNotice).toBe(false);
    });

    await test.step("3: See the notice during a longer wait, then the saved body", async () => {
      await mockPendingReview(context, token, slowReview, 4_000);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.notice).toContainText("Don't submit yet.");
      await expect(extensionPage.reviewText).toHaveValue(slowReview.body);
      await expect(extensionPage.notice).toBeHidden();
    });
  });

  test("should use one classic token for every owner", async ({
    context,
    extensionPage,
    page,
  }) => {
    const token = buildClassicToken();
    const review = buildReview();
    const nextReview = buildReview();

    await test.step("1: Choose a classic token and see its risk instead of the other steps", async () => {
      await extensionPage.openSettings();
      await expect(extensionPage.noTokensMessage).toBeVisible();
      await expect(extensionPage.ownerField).toBeVisible();
      await expect(extensionPage.classicTokenWarning).toBeHidden();
      await extensionPage.chooseClassicToken();
      await expect(extensionPage.classicTokenWarning).toBeVisible();
      await expect(extensionPage.ownerField).toBeHidden();
    });

    await test.step("2: Save the token and see its extra scope", async () => {
      await mockClassicTokenCheck(context, "gist, repo");
      await extensionPage.saveClassicToken(token);
      await expect(extensionPage.classicTokenStatus).toHaveText(
        `Saved for ${LOGIN}. It's used for every owner without their own token. It also has scopes that this extension doesn't need: gist. Remove them from the token on GitHub.`
      );
      await expect(extensionPage.owners).toContainText(
        "Classic · all other owners"
      );
      await expect(extensionPage.owners).toContainText(LOGIN);
      await expect(extensionPage.noTokensMessage).toBeHidden();
    });

    await test.step("3: Submit a review with the saved body", async () => {
      await mockPendingReview(context, token, review);
      await page.goto(ROUTES.pullRequest(buildPullRequest()));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(review.body);
      await extensionPage.submitButton.click();
      await expect(extensionPage.submittedReview).toHaveText(review.body);
    });

    await test.step("4: See the saved body for another owner", async () => {
      await mockPendingReview(context, token, nextReview);
      await page.goto(ROUTES.pullRequest(buildPullRequest()));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(nextReview.body);
    });
  });

  test("should use an owner's own token before the classic token", async ({
    context,
    extensionPage,
    page,
  }) => {
    const pullRequest = buildPullRequest();
    const token = buildToken();
    const review = buildReview();

    await test.step("1: Save a token for the owner", async () => {
      await mockTokenCheck(context, pullRequest);
      await extensionPage.saveToken(pullRequest.owner, token);
      await expect(extensionPage.owners).toContainText(
        pullRequest.owner.toLowerCase()
      );
    });

    await test.step("2: Save a classic token and see both", async () => {
      await mockClassicTokenCheck(context, "repo");
      await extensionPage.openSettings();
      await extensionPage.chooseClassicToken();
      await extensionPage.saveClassicToken(buildClassicToken());
      await expect(extensionPage.classicTokenStatus).toHaveText(
        `Saved for ${LOGIN}. It's used for every owner without their own token.`
      );
      await expect(extensionPage.ownerItems).toContainText([
        pullRequest.owner.toLowerCase(),
        "Classic · all other owners",
      ]);
    });

    await test.step("3: See the body that only the owner's token can read", async () => {
      await mockPendingReview(context, token, review);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(review.body);
    });
  });

  test("should not save a classic token without the repo scope", async ({
    context,
    extensionPage,
    page,
  }) => {
    await test.step("1: Try a token without the scope and see why it fails", async () => {
      await mockClassicTokenCheck(context, "gist, public_repo", 1_000);
      await extensionPage.openSettings();
      await extensionPage.chooseClassicToken();
      await extensionPage.saveClassicToken(buildClassicToken());
      await expect(extensionPage.fineGrainedTokenOption).toBeDisabled();
      await expect(extensionPage.classicTokenStatus).toHaveText(
        "Not saved. This token can't read private repositories, which needs the repo scope. For public ones, try a fine-grained token first."
      );
      await expect(extensionPage.fineGrainedTokenOption).toBeEnabled();
    });

    await test.step("2: Open the box and still be asked for a token", async () => {
      await page.goto(ROUTES.pullRequest(buildPullRequest()));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.addTokenButton).toBeVisible();
    });
  });

  test("should name the owners that stay turned off after saving a classic token", async ({
    context,
    extensionPage,
    page,
  }) => {
    const pullRequest = buildPullRequest();
    const owner = pullRequest.owner.toLowerCase();
    const token = buildClassicToken();
    const review = buildReview();

    await test.step("1: Choose not to be asked again for the owner", async () => {
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await extensionPage.stopAsking();
      await extensionPage.openSettings();
      await extensionPage.chooseClassicToken();
      await expect(extensionPage.turnedOffOwners).toContainText(owner);
    });

    await test.step("2: Save a classic token and see that the owner is still off", async () => {
      await mockClassicTokenCheck(context, "repo");
      await extensionPage.saveClassicToken(token);
      await expect(extensionPage.classicTokenStatus).toHaveText(
        `Saved for ${LOGIN}. It's used for every owner without their own token, except those you turned off: ${owner}. You can turn them on under Turned off.`
      );
    });

    await test.step("3: Turn on the owner and see the saved body", async () => {
      await extensionPage.turnOn();
      await expect(extensionPage.turnedOffOwners).toBeHidden();
      await expect(extensionPage.classicTokenStatus).toBeEmpty();
      await mockPendingReview(context, token, review);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(review.body);
    });
  });

  test("should stop using a classic token after it's removed", async ({
    context,
    extensionPage,
    page,
  }) => {
    await test.step("1: Save a classic token", async () => {
      await mockClassicTokenCheck(context, "repo");
      await extensionPage.openSettings();
      await extensionPage.chooseClassicToken();
      await extensionPage.saveClassicToken(buildClassicToken());
      await expect(extensionPage.classicTokenStatus).toContainText(
        `Saved for ${LOGIN}.`
      );
    });

    await test.step("2: Remove it and no longer see it as saved", async () => {
      await extensionPage.removeClassicToken();
      await expect(extensionPage.savedTokensStatus).toHaveText(
        "Removed the classic token. It still works on GitHub until it expires or you delete it there."
      );
      await expect(extensionPage.owners).toBeEmpty();
      await expect(extensionPage.classicTokenStatus).toBeEmpty();
    });

    await test.step("3: Open the box and be asked for a token", async () => {
      await page.goto(ROUTES.pullRequest(buildPullRequest()));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.addTokenButton).toBeVisible();
    });
  });

  test("should turn on an owner again after a token is saved for it", async ({
    context,
    extensionPage,
    page,
  }) => {
    const pullRequest = buildPullRequest();
    const token = buildToken();
    const review = buildReview();

    await test.step("1: Choose not to be asked again for the owner", async () => {
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await extensionPage.stopAsking();
      await extensionPage.openSettings();
      await expect(extensionPage.turnedOffOwners).toContainText(
        pullRequest.owner.toLowerCase()
      );
    });

    await test.step("2: Save a token for the owner and see it turned on", async () => {
      await mockTokenCheck(context, pullRequest);
      await extensionPage.saveToken(pullRequest.owner, token);
      await expect(extensionPage.turnedOffOwners).toBeHidden();
    });

    await test.step("3: See the saved body", async () => {
      await mockPendingReview(context, token, review);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(review.body);
    });
  });

  test("should keep using an owner's token after an update from an older version", async ({
    context,
    extensionPage,
    page,
  }) => {
    const pullRequest = buildPullRequest();
    const token = buildToken();
    const review = buildReview();

    await test.step("1: Save a token for an owner and turn the owner off", async () => {
      await mockTokenCheck(context, pullRequest);
      await extensionPage.saveToken(pullRequest.owner, token);
      await expect(extensionPage.owners).toContainText(
        pullRequest.owner.toLowerCase()
      );
      await mockPendingReview(context, buildToken(), review);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await extensionPage.turnOff();
      await extensionPage.openSettings();
      await expect(extensionPage.turnedOffOwners).toContainText(
        pullRequest.owner.toLowerCase()
      );
    });

    await test.step("2: Update from an older version and see the owner turned on", async () => {
      await updateFromOlderVersion(context);
      await expect(extensionPage.turnedOffOwners).toBeHidden();
    });

    await test.step("3: Update again and see the saved body, without the settings opening", async () => {
      await closeOtherPages(context, page);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await sendUpdateEvent(context);
      await mockPendingReview(context, token, review);
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(review.body);
      expect(context.pages().map(openPage => openPage.url())).not.toContain(
        extensionPage.settingsUrl
      );
    });
  });

  test("should ask to reload the extension when the background script is outdated", async ({
    extensionPage,
    page,
  }) => {
    // An outdated background script doesn't know the message, so it doesn't answer.
    await page.addInitScript(
      "chrome.runtime.sendMessage = () => Promise.resolve()"
    );
    await extensionPage.openSettings();
    await extensionPage.chooseClassicToken();
    await extensionPage.saveClassicToken(buildClassicToken());
    await expect(extensionPage.classicTokenStatus).toHaveText(
      "Not saved. Reload the extension on chrome://extensions, then try again."
    );
    await expect(extensionPage.fineGrainedTokenOption).toBeEnabled();
  });

  test("should not show the warning again after an owner is turned off", async ({
    context,
    extensionPage,
    page,
  }) => {
    const pullRequest = buildPullRequest();
    const review = buildReview();

    await test.step("1: Save a token that doesn't work for the owner", async () => {
      await mockTokenCheck(context, pullRequest);
      await extensionPage.saveToken(pullRequest.owner, buildToken());
      await expect(extensionPage.owners).toContainText(
        pullRequest.owner.toLowerCase()
      );
    });

    await test.step("2: See the warning and open the settings from it", async () => {
      await mockPendingReview(context, buildToken(), review);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await extensionPage.openSettingsFromNotice();
    });

    await test.step("3: Return, turn off the owner before GitHub answers and see no warning", async () => {
      await mockPendingReview(context, buildToken(), review, 1_500);
      const answer = waitForPendingReviewAnswer(context);
      await page.evaluate("window.dispatchEvent(new Event('focus'))");
      await extensionPage.turnOff();
      await expect(extensionPage.notice).toBeHidden();
      await answer;
      await expect(
        extensionPage.notice.waitFor({ timeout: 1_000 })
      ).rejects.toThrow("Timeout");
    });
  });

  test("should turn off an owner that blocks the classic token", async ({
    context,
    extensionPage,
    page,
  }) => {
    const pullRequest = buildPullRequest();
    const otherPullRequest = buildPullRequest();
    const token = buildClassicToken();
    const review = buildReview();
    const requestedOwners = trackRequestedOwners(context);

    await test.step("1: Save a classic token", async () => {
      await mockClassicTokenCheck(context, "repo");
      await extensionPage.openSettings();
      await extensionPage.chooseClassicToken();
      await extensionPage.saveClassicToken(token);
      await expect(extensionPage.owners).toContainText(
        "Classic · all other owners"
      );
    });

    await test.step("2: Open the box and see that the token doesn't work", async () => {
      await mockPendingReview(context, buildClassicToken(), review);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.notice).toContainText(
        "Couldn't load your saved summary"
      );
      expect(requestedOwners).toEqual([pullRequest.owner]);
    });

    await test.step("3: Turn off the owner and see it in the settings", async () => {
      await extensionPage.turnOff();
      await expect(extensionPage.notice).toBeHidden();
      await extensionPage.openSettings();
      await expect(extensionPage.turnedOffOwners).toContainText(
        pullRequest.owner.toLowerCase()
      );
    });

    await test.step("4: Open its box and another owner's, and see only the other body", async () => {
      await mockPendingReview(context, token, review);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await extensionPage.cancelButton.click();
      await page.goto(ROUTES.pullRequest(otherPullRequest));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(review.body);
      expect(requestedOwners).toEqual([
        pullRequest.owner,
        otherPullRequest.owner,
      ]);
    });

    await test.step("5: Turn it on again and see the saved body", async () => {
      await extensionPage.openSettings();
      await extensionPage.turnOn();
      await expect(extensionPage.turnedOffOwners).toBeHidden();
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(review.body);
    });
  });
});
