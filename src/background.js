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

const PRIVATE_REPOSITORIES_QUERY = `
  query ($owner: String!) {
    repositoryOwner(login: $owner) {
      repositories(privacy: PRIVATE, ownerAffiliations: OWNER, first: 1) {
        totalCount
      }
    }
  }`;

const getToken = async owner => {
  const { tokens = {} } = await chrome.storage.local.get("tokens");
  const key = owner.toLowerCase();

  return Object.hasOwn(tokens, key) ? tokens[key] : null;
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

const fetchFromGithub = async (token, path) =>
  (await requestGithub(token, path)).json();

const queryGithub = async (token, query, variables) => {
  const response = await requestGithub(token, "/graphql", {
    method: "POST",
    body: JSON.stringify({ query, variables }),
  });
  const { data, errors } = await response.json();
  if (errors?.length) throw new Error(errors[0].message);

  return data;
};

const fetchPendingReview = async ({ owner, repo, number, login }) => {
  const token = await getToken(owner);
  if (!token) return { needsToken: !(await isMuted(owner)) };

  const { viewer, repository } = await queryGithub(
    token,
    PENDING_REVIEW_QUERY,
    { owner, repo, number }
  );
  if (viewer.login !== login) {
    throw new Error(
      `The token for "${owner}" belongs to ${viewer.login}, not to the account you're signed in with.`
    );
  }

  return { review: repository.pullRequest.reviews.nodes[0] ?? null };
};

// Anyone can read public repositories, so only a private one shows what the token allows.
const checkClassicToken = async ({ owner, token }) => {
  const response = await requestGithub(token, "/user");
  const { login } = await response.json();
  const scopes = response.headers.get("X-OAuth-Scopes")?.split(", ") ?? [];
  if (!scopes.includes("repo")) {
    throw new Error(
      "This token can't read private repositories, which needs the repo scope. For public ones, try a fine-grained token first."
    );
  }

  const { repositoryOwner } = await queryGithub(
    token,
    PRIVATE_REPOSITORIES_QUERY,
    { owner }
  );
  if (!repositoryOwner) {
    throw new Error(`GitHub has no user or organization named "${owner}".`);
  }

  return {
    login,
    isVerified: repositoryOwner.repositories.totalCount > 0,
    extraScopes: scopes.filter(scope => scope !== "repo"),
  };
};

const checkFineGrainedToken = async ({ owner, token }) => {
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

const checkToken = ({ owner, token }) =>
  token.startsWith("ghp_")
    ? checkClassicToken({ owner, token })
    : checkFineGrainedToken({ owner, token });

const describeError = ({ name, message }) => {
  if (name === "TimeoutError") {
    return `GitHub didn't answer in ${TIMEOUT_MS / 1000} seconds.`;
  }
  if (name === "TypeError") return "GitHub couldn't be reached.";

  return message.endsWith(".") ? message : `${message}.`;
};

const HANDLERS = { fetchPendingReview, checkToken, muteOwner };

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
