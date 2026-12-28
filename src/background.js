const TIMEOUT_MS = 10_000;

// Keeps the tokens out of reach of the script that runs on github.com.
chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

const PENDING_REVIEW_QUERY = `
  query ($owner: String!, $repo: String!, $number: Int!) {
    viewer { login }
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $number) {
        reviews(states: PENDING, first: 1) { nodes { id body } }
      }
    }
  }`;

// A classic token isn't tied to an owner, so it's used for those without their own token.
const getToken = async owner => {
  const { tokens = {}, classicToken = null } = await chrome.storage.local.get([
    "tokens",
    "classicToken",
  ]);
  const key = owner.toLowerCase();

  return Object.hasOwn(tokens, key) ? tokens[key] : classicToken;
};

const getMutedOwners = async () =>
  (await chrome.storage.local.get("mutedOwners")).mutedOwners ?? [];

const isMuted = async owner =>
  (await getMutedOwners()).includes(owner.toLowerCase());

const muteOwner = async ({ owner }) => {
  const owners = new Set(await getMutedOwners()).add(owner.toLowerCase());
  await chrome.storage.local.set({ mutedOwners: [...owners] });
};

const requestGithub = async (token, path, options) => {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    credentials: "omit",
    redirect: "error",
    ...options,
  });

  if (response.status === 401) {
    throw new Error("The token has expired or isn't valid.");
  }
  if (!response.ok) {
    const error = new Error(`GitHub answered ${response.status}.`);
    throw Object.assign(error, { status: response.status });
  }

  return response;
};

const fetchFromGithub = async (token, path, options) =>
  (await requestGithub(token, path, options)).json();

const fetchPendingReview = async ({ owner, repo, number, login }) => {
  if (await isMuted(owner)) return {};

  const token = await getToken(owner);
  if (!token) return { needsToken: true };

  const { data, errors } = await fetchFromGithub(token, "/graphql", {
    method: "POST",
    body: JSON.stringify({
      query: PENDING_REVIEW_QUERY,
      variables: { owner, repo, number },
    }),
  });
  if (errors?.length) throw new Error(errors[0].message);

  const { viewer, repository } = data;
  if (viewer.login !== login) {
    throw new Error(
      `The token used for "${owner}" belongs to ${viewer.login}, not to the account you're signed in with.`
    );
  }

  return { review: repository.pullRequest.reviews.nodes[0] ?? null };
};

// Anyone can read public repositories, so only a private one shows what the token allows.
const checkToken = async ({ owner, token }) => {
  const { login } = await fetchFromGithub(token, "/user");
  const repositories = await fetchFromGithub(
    token,
    "/user/repos?visibility=private&per_page=100"
  );
  if (!repositories.length) return { login, isVerified: false };

  const repository = repositories.find(
    ({ owner: { login } }) => login.toLowerCase() === owner.toLowerCase()
  );
  if (!repository) {
    throw new Error(
      `This token is for "${repositories[0].owner.login}", not for "${owner}".`
    );
  }

  try {
    await fetchFromGithub(
      token,
      `/repos/${repository.full_name}/pulls?per_page=1`
    );
  } catch (error) {
    if (error.status !== 403) throw error;
    throw new Error(
      "This token can't read pull requests. On GitHub, set Pull requests to Read-only.",
      { cause: error }
    );
  }

  return { login, isVerified: true };
};

const checkClassicToken = async ({ token }) => {
  const response = await requestGithub(token, "/user");
  const { login } = await response.json();
  const scopes = response.headers.get("X-OAuth-Scopes")?.split(", ") ?? [];
  if (!scopes.includes("repo")) {
    throw new Error(
      "This token can't read private repositories, which needs the repo scope. For public ones, try a fine-grained token first."
    );
  }

  return { login, extraScopes: scopes.filter(scope => scope !== "repo") };
};

const describeError = ({ name, message }) => {
  if (name === "TimeoutError") {
    return `GitHub didn't answer in ${TIMEOUT_MS / 1000} seconds.`;
  }
  if (name === "TypeError") return "GitHub couldn't be reached.";

  return message.endsWith(".") ? message : `${message}.`;
};

const HANDLERS = {
  fetchPendingReview,
  checkToken,
  checkClassicToken,
  muteOwner,
};

// Before 1.3.0, an owner's token was used even if the owner was turned off.
// This runs once and doesn't check the old version, because Chrome reports the new one if it was restarted first.
const unmuteOwnersWithToken = async () => {
  const {
    tokens = {},
    mutedOwners = [],
    areMutedOwnersUpdated,
  } = await chrome.storage.local.get([
    "tokens",
    "mutedOwners",
    "areMutedOwnersUpdated",
  ]);
  if (areMutedOwnersUpdated) return;

  await chrome.storage.local.set({
    areMutedOwnersUpdated: true,
    mutedOwners: mutedOwners.filter(owner => !Object.hasOwn(tokens, owner)),
  });
};

// Updates and reloads also fire this event, but only a new install needs a token.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.runtime.openOptionsPage();
  unmuteOwnersWithToken();
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "openOptions") {
    const query = new URLSearchParams({ owner: message.owner });
    chrome.tabs.create({
      url: chrome.runtime.getURL(`src/options.html?${query}`),
    });

    return false;
  }

  const handler = HANDLERS[message.type];
  if (!handler) return false;

  handler(message).then(sendResponse, error =>
    sendResponse({ error: describeError(error) })
  );

  // Keeps the channel open for the async answer.
  return true;
});
