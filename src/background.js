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

const getToken = async owner => {
  const { tokens = {} } = await chrome.storage.local.get("tokens");
  const key = owner.toLowerCase();
  if (!Object.hasOwn(tokens, key)) {
    throw new Error(`No token is saved for "${owner}".`);
  }

  return tokens[key];
};

const fetchFromGithub = async (token, variables) => {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query: PENDING_REVIEW_QUERY, variables }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    credentials: "omit",
    redirect: "error",
  });

  if (response.status === 401) {
    throw new Error(
      `The token for "${variables.owner}" has expired or isn't valid.`
    );
  }
  if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);

  const { data, errors } = await response.json();
  if (errors?.length) throw new Error(errors[0].message);

  return data;
};

const fetchPendingReview = async ({ owner, repo, number, login }) => {
  const token = await getToken(owner);
  const { viewer, repository } = await fetchFromGithub(token, {
    owner,
    repo,
    number,
  });
  if (viewer.login !== login) {
    throw new Error(
      `The token for "${owner}" belongs to ${viewer.login}, not to the account you're signed in with.`
    );
  }

  return repository.pullRequest.reviews.nodes[0] ?? null;
};

const describeError = ({ name, message }) => {
  if (name === "TimeoutError") {
    return `GitHub didn't answer in ${TIMEOUT_MS / 1000} seconds.`;
  }
  if (name === "TypeError") return "GitHub couldn't be reached.";

  return message.endsWith(".") ? message : `${message}.`;
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "openOptions") {
    chrome.runtime.openOptionsPage();

    return false;
  }

  if (message.type !== "fetchPendingReview") return false;

  fetchPendingReview(message).then(
    review => sendResponse({ review }),
    error => sendResponse({ error: describeError(error) })
  );

  // Keeps the channel open for the async answer.
  return true;
});
