const { homepage_url: HOMEPAGE_URL } = chrome.runtime.getManifest();
const TOKEN_DESCRIPTION = `Reads my pending review. Powered by Pending Review Keeper for GitHub: ${HOMEPAGE_URL}`;

const kindChoice = document.getElementById("kinds");
const form = document.getElementById("form");
const ownerInput = document.getElementById("owner");
const tokenInput = document.getElementById("token");
const createTokenLink = document.getElementById("create-token");
const classicForm = document.getElementById("classic-form");
const classicTokenInput = document.getElementById("classic-token");
const classicStatusMessage = document.getElementById("classic-status");
const createClassicTokenLink = document.getElementById("create-classic-token");
const saveButton = document.getElementById("save");
const saveClassicButton = document.getElementById("save-classic");
const statusMessage = document.getElementById("status");
const savedStatusMessage = document.getElementById("saved-status");
const ownerList = document.getElementById("owners");
const mutedSection = document.getElementById("muted");
const mutedList = document.getElementById("muted-owners");

const getSettings = () =>
  chrome.storage.local.get({
    tokens: {},
    classicToken: null,
    classicLogin: null,
    mutedOwners: [],
  });

// Only the latest message stays, because it can make an earlier one wrong.
const clearStatus = () => {
  [statusMessage, classicStatusMessage, savedStatusMessage].forEach(element =>
    element.replaceChildren()
  );
};

const showStatus = (element, text, state) => {
  clearStatus();
  element.textContent = text;
  element.dataset.state = state;
};

// An outdated background script doesn't answer, for example after an update without a reload.
const requestCheck = async (button, message) => {
  button.disabled = true;
  kindChoice.disabled = true;
  const reply = await chrome.runtime.sendMessage(message).catch(() => null);
  button.disabled = false;
  kindChoice.disabled = false;

  return (
    reply ?? {
      error: "Reload the extension on chrome://extensions, then try again.",
    }
  );
};

const createItem = ({
  name,
  kind,
  label,
  description,
  itemTestId,
  buttonTestId,
  onClick,
}) => {
  const item = document.createElement("li");
  item.dataset.testid = itemTestId;
  const button = document.createElement("button");
  button.dataset.testid = buttonTestId;
  button.textContent = label;
  button.ariaLabel = description;
  button.addEventListener("click", onClick);
  const text = document.createElement("div");
  text.append(name);
  if (kind) {
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = kind;
    text.append(hint);
  }
  item.append(text, button);

  return item;
};

const removeToken = async owner => {
  const { tokens } = await getSettings();
  delete tokens[owner];
  await chrome.storage.local.set({ tokens });
  showStatus(
    savedStatusMessage,
    `Removed the token for ${owner}. It still works on GitHub until it expires or you delete it there.`,
    "success"
  );
};

const removeClassicToken = async () => {
  await chrome.storage.local.remove(["classicToken", "classicLogin"]);
  showStatus(
    savedStatusMessage,
    "Removed the classic token. It still works on GitHub until it expires or you delete it there.",
    "success"
  );
};

const unmuteOwner = async owner => {
  const { mutedOwners } = await getSettings();
  await chrome.storage.local.set({
    mutedOwners: mutedOwners.filter(mutedOwner => mutedOwner !== owner),
  });
  clearStatus();
};

const render = async () => {
  const { tokens, classicToken, classicLogin, mutedOwners } =
    await getSettings();

  ownerList.replaceChildren(
    ...Object.keys(tokens)
      .sort()
      .map(owner =>
        createItem({
          name: owner,
          kind: "Fine-grained",
          label: "Remove",
          description: `Remove the token for ${owner}`,
          itemTestId: "saved-token-item",
          buttonTestId: "remove-token-button",
          onClick: () => removeToken(owner),
        })
      )
  );
  if (classicToken) {
    ownerList.append(
      createItem({
        name: classicLogin ?? "Classic token",
        kind: "Classic · all other owners",
        label: "Remove",
        description: "Remove the classic token",
        itemTestId: "saved-token-item",
        buttonTestId: "remove-classic-token-button",
        onClick: removeClassicToken,
      })
    );
  }
  mutedSection.hidden = !mutedOwners.length;
  mutedList.replaceChildren(
    ...mutedOwners.sort().map(owner =>
      createItem({
        name: owner,
        label: "Turn on",
        description: `Turn on for ${owner}`,
        itemTestId: "turned-off-owner-item",
        buttonTestId: "turn-on-owner-button",
        onClick: () => unmuteOwner(owner),
      })
    )
  );
};

document.getElementById("repository").href = HOMEPAGE_URL;

ownerInput.value = new URLSearchParams(location.search).get("owner") ?? "";

createTokenLink.addEventListener("click", event => {
  if (!ownerInput.reportValidity()) {
    event.preventDefault();

    return;
  }

  const owner = ownerInput.value.trim();
  const url = new URL(createTokenLink.href);
  url.search = new URLSearchParams({
    name: `Pending Review Keeper - ${owner}`.slice(0, 40),
    description: TOKEN_DESCRIPTION,
    target_name: owner,
    expires_in: 90,
    pull_requests: "read",
  });
  createTokenLink.href = url;
});

createClassicTokenLink.search = new URLSearchParams({
  description: TOKEN_DESCRIPTION,
  scopes: "repo",
  default_expires_at: 90,
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  const owner = ownerInput.value.trim().toLowerCase();
  const token = tokenInput.value.trim();

  showStatus(statusMessage, "Checking the token…", "pending");
  const { login, isVerified, error } = await requestCheck(saveButton, {
    type: "checkToken",
    owner,
    token,
  });
  if (error) {
    showStatus(statusMessage, `Not saved. ${error}`, "error");

    return;
  }

  const { tokens } = await getSettings();
  await chrome.storage.local.set({ tokens: { ...tokens, [owner]: token } });
  await unmuteOwner(owner);
  form.reset();
  if (isVerified) {
    showStatus(
      statusMessage,
      `Saved for ${owner}. It can read pull requests as ${login}.`,
      "success"
    );
  } else {
    showStatus(
      statusMessage,
      `Saved for ${owner}, but not checked: it reaches no private repositories. If it should, check on GitHub that the token has access and that the organization has approved it.`,
      "warning"
    );
  }
});

classicForm.addEventListener("submit", async event => {
  event.preventDefault();
  const token = classicTokenInput.value.trim();

  showStatus(classicStatusMessage, "Checking the token…", "pending");
  const { login, extraScopes, error } = await requestCheck(saveClassicButton, {
    type: "checkClassicToken",
    token,
  });
  if (error) {
    showStatus(classicStatusMessage, `Not saved. ${error}`, "error");

    return;
  }

  await chrome.storage.local.set({ classicToken: token, classicLogin: login });
  classicForm.reset();
  const { mutedOwners } = await getSettings();
  const usage = "It's used for every owner without their own token";
  const messages = [
    `Saved for ${login}.`,
    mutedOwners.length
      ? `${usage}, except those you turned off: ${mutedOwners.sort().join(", ")}. You can turn them on under Turned off.`
      : `${usage}.`,
  ];
  if (extraScopes.length) {
    messages.push(
      `It also has scopes that this extension doesn't need: ${extraScopes.join(", ")}. Remove them from the token on GitHub.`
    );
  }
  showStatus(
    classicStatusMessage,
    messages.join(" "),
    mutedOwners.length || extraScopes.length ? "warning" : "success"
  );
});

chrome.storage.onChanged.addListener(render);
render();
