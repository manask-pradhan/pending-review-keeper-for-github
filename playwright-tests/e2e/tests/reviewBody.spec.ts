import { faker } from "@faker-js/faker";
import { expect } from "@playwright/test";

import { ROUTES } from "@constants";
import test from "@fixtures";
import {
  buildPullRequest,
  buildReview,
  buildToken,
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
});
