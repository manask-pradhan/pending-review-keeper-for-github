import { setTimeout } from "node:timers/promises";

import { faker } from "@faker-js/faker";
import { chromium, expect } from "@playwright/test";

import {
  API_URL,
  EXTENSION_DIR,
  GITHUB_URL,
  GRAPHQL_URL,
  LOGIN,
  PULL_REQUEST_PAGE,
} from "@constants";

import type { BrowserContext, Page } from "@playwright/test";

export interface PullRequest {
  owner: string;
  repo: string;
  number: number;
}

export interface Review {
  id: string;
  body: string;
}

export const buildPullRequest = (): PullRequest => ({
  owner: `Owner-${faker.string.alphanumeric(8)}`,
  repo: faker.string.alpha({ length: 8, casing: "lower" }),
  number: faker.number.int({ min: 1, max: 9999 }),
});

export const buildToken = () => `github_pat_${faker.string.alphanumeric(40)}`;

export const buildClassicToken = () => `ghp_${faker.string.alphanumeric(36)}`;

export const buildReview = (): Review => ({
  id: faker.string.uuid(),
  body: `**${faker.lorem.sentence()}**\n\n- ${faker.lorem.sentence()}`,
});

export const launchWithExtension = async (userDataDir: string) => {
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    args: [
      `--disable-extensions-except=${EXTENSION_DIR}`,
      `--load-extension=${EXTENSION_DIR}`,
    ],
  });
  await context.route(`${GITHUB_URL}/**`, route =>
    route.fulfill({ path: PULL_REQUEST_PAGE })
  );
  // The settings open in any blank tab, so a test can't open its own before that.
  await expect
    .poll(() => context.pages().map(page => page.url()))
    .toContainEqual(expect.stringMatching(/\/src\/options\.html$/));

  return context;
};

// Playwright can't click the browser's toolbar, so this sends the event that a click causes.
export const clickToolbarIcon = (context: BrowserContext) =>
  context.serviceWorkers()[0].evaluate("chrome.action.onClicked.dispatch()");

export const sendUpdateEvent = (context: BrowserContext) =>
  context
    .serviceWorkers()[0]
    .evaluate('chrome.runtime.onInstalled.dispatch({ reason: "update" })');

// Older versions didn't save this setting.
export const updateFromOlderVersion = async (context: BrowserContext) => {
  await context
    .serviceWorkers()[0]
    .evaluate('chrome.storage.local.remove("areMutedOwnersUpdated")');
  await sendUpdateEvent(context);
};

export const closeOtherPages = (context: BrowserContext, page: Page) =>
  Promise.all(
    context
      .pages()
      .filter(openPage => openPage !== page)
      .map(openPage => openPage.close())
  );

export const mockTokenCheck = async (
  context: BrowserContext,
  { owner, repo }: PullRequest
) => {
  await context.route(`${API_URL}/user`, route =>
    route.fulfill({ json: { login: LOGIN } })
  );
  await context.route(`${API_URL}/user/repos?*`, route =>
    route.fulfill({
      json: [{ full_name: `${owner}/${repo}`, owner: { login: owner } }],
    })
  );
  await context.route(`${API_URL}/repos/${owner}/${repo}/pulls?*`, route =>
    route.fulfill({ json: [] })
  );
};

export const mockClassicTokenCheck = (
  context: BrowserContext,
  scopes: string,
  delayMs = 0
) =>
  context.route(`${API_URL}/user`, async route => {
    await setTimeout(delayMs);

    return route.fulfill({
      headers: { "X-OAuth-Scopes": scopes },
      json: { login: LOGIN },
    });
  });

export const waitForPendingReviewAnswer = (context: BrowserContext) =>
  context.waitForEvent("response", response => response.url() === GRAPHQL_URL);

export const trackRequestedOwners = (context: BrowserContext) => {
  const owners: string[] = [];
  context.on("request", request => {
    if (request.url() !== GRAPHQL_URL) return;
    const { variables } = request.postDataJSON() as { variables: PullRequest };
    owners.push(variables.owner);
  });

  return owners;
};

export const mockPendingReview = (
  context: BrowserContext,
  token: string,
  review: Review,
  delayMs = 0
) =>
  context.route(GRAPHQL_URL, async route => {
    await setTimeout(delayMs);
    if (route.request().headers().authorization !== `Bearer ${token}`) {
      return route.fulfill({ status: 401 });
    }

    return route.fulfill({
      json: {
        data: {
          viewer: { login: LOGIN },
          repository: { pullRequest: { reviews: { nodes: [review] } } },
        },
      },
    });
  });
