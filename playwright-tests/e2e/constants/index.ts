import { resolve } from "node:path";

import type { PullRequest } from "@utils";

export const EXTENSION_DIR = resolve(__dirname, "../../..");
export const PULL_REQUEST_PAGE = resolve(
  __dirname,
  "../assets/pullRequest.html"
);

export const LOGIN = "octocat";

export const GITHUB_URL = "https://github.com";
export const REPOSITORY_URL = `${GITHUB_URL}/manask-pradhan/pending-review-keeper-for-github`;
export const API_URL = "https://api.github.com";
export const GRAPHQL_URL = `${API_URL}/graphql`;

export const ROUTES = {
  pullRequest: ({ owner, repo, number }: PullRequest) =>
    `${GITHUB_URL}/${owner}/${repo}/pull/${number}/changes`,
};
