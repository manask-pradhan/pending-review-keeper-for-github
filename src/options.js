const form = document.getElementById("form");
const ownerInput = document.getElementById("owner");
const tokenInput = document.getElementById("token");
const createTokenLink = document.getElementById("create-token");
const saveButton = document.getElementById("save");
const statusMessage = document.getElementById("status");
const list = document.getElementById("owners");

const getTokens = async () =>
  (await chrome.storage.local.get("tokens")).tokens ?? {};

const showStatus = (text, state) => {
  statusMessage.textContent = text;
  statusMessage.dataset.state = state;
};

const render = async () => {
  const owners = Object.keys(await getTokens()).sort();

  list.replaceChildren(
    ...owners.map(owner => {
      const item = document.createElement("li");
      const removeButton = document.createElement("button");
      removeButton.textContent = "Remove";
      removeButton.ariaLabel = `Remove the token for ${owner}`;
      removeButton.addEventListener("click", async () => {
        const tokens = await getTokens();
        delete tokens[owner];
        await chrome.storage.local.set({ tokens });
        showStatus(`Removed the token for ${owner}.`, "success");
        render();
      });
      item.append(owner, removeButton);

      return item;
    })
  );
};

createTokenLink.addEventListener("click", event => {
  if (!ownerInput.reportValidity()) {
    event.preventDefault();

    return;
  }

  const owner = ownerInput.value.trim();
  const url = new URL(createTokenLink.href);
  url.search = new URLSearchParams({
    name: `Pending Review Keeper - ${owner}`.slice(0, 40),
    description: `Lets Pending Review Keeper read your pending review. ${chrome.runtime.getManifest().homepage_url}`,
    target_name: owner,
    expires_in: 90,
    pull_requests: "read",
  });
  createTokenLink.href = url;
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  const owner = ownerInput.value.trim().toLowerCase();
  const token = tokenInput.value.trim();

  saveButton.disabled = true;
  showStatus("Checking the token…", "pending");
  const { login, isVerified, error } = await chrome.runtime.sendMessage({
    type: "checkToken",
    owner,
    token,
  });
  saveButton.disabled = false;
  if (error) {
    showStatus(`Not saved. ${error}`, "error");

    return;
  }

  const tokens = await getTokens();
  await chrome.storage.local.set({ tokens: { ...tokens, [owner]: token } });
  form.reset();
  render();
  if (isVerified) {
    showStatus(
      `Saved for ${owner}. It can read pull requests as ${login}.`,
      "success"
    );
  } else {
    showStatus(
      `Saved for ${owner}, but not checked: it reaches no private repositories. If it should, check its repository access and approval on GitHub.`,
      "warning"
    );
  }
});

render();
