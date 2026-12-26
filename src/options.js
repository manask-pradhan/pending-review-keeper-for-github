const form = document.getElementById("form");
const ownerInput = document.getElementById("owner");
const tokenInput = document.getElementById("token");
const createTokenLink = document.getElementById("create-token");
const saveButton = document.getElementById("save");
const statusMessage = document.getElementById("status");
const ownerList = document.getElementById("owners");
const mutedSection = document.getElementById("muted");
const mutedList = document.getElementById("muted-owners");

const getSettings = () =>
  chrome.storage.local.get({ tokens: {}, mutedOwners: [] });

const showStatus = (text, state) => {
  statusMessage.textContent = text;
  statusMessage.dataset.state = state;
};

const createItem = ({ owner, label, description, onClick }) => {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.textContent = label;
  button.ariaLabel = description;
  button.addEventListener("click", onClick);
  item.append(owner, button);

  return item;
};

const removeToken = async owner => {
  const { tokens } = await getSettings();
  delete tokens[owner];
  await chrome.storage.local.set({ tokens });
  showStatus(`Removed the token for ${owner}.`, "success");
};

const unmuteOwner = async owner => {
  const { mutedOwners } = await getSettings();
  await chrome.storage.local.set({
    mutedOwners: mutedOwners.filter(mutedOwner => mutedOwner !== owner),
  });
};

const render = async () => {
  const { tokens, mutedOwners } = await getSettings();

  ownerList.replaceChildren(
    ...Object.keys(tokens)
      .sort()
      .map(owner =>
        createItem({
          owner,
          label: "Remove",
          description: `Remove the token for ${owner}`,
          onClick: () => removeToken(owner),
        })
      )
  );
  mutedSection.hidden = !mutedOwners.length;
  mutedList.replaceChildren(
    ...mutedOwners.sort().map(owner =>
      createItem({
        owner,
        label: "Turn on",
        description: `Turn on for ${owner}`,
        onClick: () => unmuteOwner(owner),
      })
    )
  );
};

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
    description: `Reads my pending review. Powered by Pending Review Keeper for GitHub: ${chrome.runtime.getManifest().homepage_url}`,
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

  const { tokens } = await getSettings();
  await chrome.storage.local.set({ tokens: { ...tokens, [owner]: token } });
  await unmuteOwner(owner);
  form.reset();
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

chrome.storage.onChanged.addListener(render);
render();
