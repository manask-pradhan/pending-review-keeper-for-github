import { faker } from "@faker-js/faker";
import { expect } from "@playwright/test";

import { LOGIN, ROUTES } from "@constants";
import test from "@fixtures";
import {
  buildClassicToken,
  buildPullRequest,
  buildReview,
  buildToken,
  mockClassicTokenCheck,
  mockPendingReview,
  mockTokenCheck,
} from "@utils";

test.describe("Review body", () => {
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

  test("should fill in the saved body with a classic token", async ({
    context,
    extensionPage,
    page,
  }) => {
    const pullRequest = buildPullRequest();
    const token = buildClassicToken();
    const review = buildReview();

    await test.step("1: Paste a classic token and see its risk", async () => {
      await mockClassicTokenCheck(context, "gist, repo");
      await extensionPage.fillToken(pullRequest.owner, token);
      await expect(extensionPage.classicTokenWarning).toBeVisible();
    });

    await test.step("2: Save the token and see its extra scope", async () => {
      await extensionPage.saveButton.click();
      await expect(extensionPage.saveStatus).toHaveText(
        `Saved for ${pullRequest.owner.toLowerCase()}. It can read pull requests as ${LOGIN}. It also has scopes that this extension doesn't need: gist. Remove them from the token on GitHub.`
      );
      await expect(extensionPage.owners).toContainText(
        pullRequest.owner.toLowerCase()
      );
    });

    await test.step("3: Open the box and see the saved body", async () => {
      await mockPendingReview(context, token, review);
      await page.goto(ROUTES.pullRequest(pullRequest));
      await extensionPage.openBoxButton.click();
      await expect(extensionPage.reviewText).toHaveValue(review.body);
    });

    await test.step("4: Submit the review with that body", async () => {
      await extensionPage.submitButton.click();
      await expect(extensionPage.submittedReview).toHaveText(review.body);
    });
  });

  test("should not save a classic token without the repo scope", async ({
    context,
    extensionPage,
  }) => {
    const { owner: rejectedOwner } = buildPullRequest();
    const { owner: savedOwner } = buildPullRequest();

    await test.step("1: Try a token without the scope and see why it fails", async () => {
      await mockClassicTokenCheck(context, "gist, public_repo");
      await extensionPage.saveToken(rejectedOwner, buildClassicToken());
      await expect(extensionPage.saveStatus).toHaveText(
        "Not saved. This token can't read private repositories, which needs the repo scope. For public ones, try a fine-grained token first."
      );
    });

    await test.step("2: Save a token with the scope and see only that owner", async () => {
      await mockClassicTokenCheck(context, "repo");
      await extensionPage.saveToken(savedOwner, buildClassicToken());
      await expect(extensionPage.saveStatus).toHaveText(
        `Saved for ${savedOwner.toLowerCase()}. It can read pull requests as ${LOGIN}.`
      );
      await expect(extensionPage.owners.getByRole("listitem")).toContainText([
        savedOwner.toLowerCase(),
      ]);
    });
  });
});
