const DIALOG_TITLES = ["Finish your review", "Finish your comments"];
const RECORD_KEY_PREFIX = "pending-review-keeper:";
// GitHub usually answers in under a second, and a shorter delay makes the notice blink.
const LOADING_NOTICE_DELAY_MS = 2_000;

// Read now, because an outdated script can't ask for it later.
const { name: EXTENSION_NAME, homepage_url: HOMEPAGE_URL } =
  chrome.runtime.getManifest();
const TONES = {
  info: {
    background: "var(--bgColor-accent-muted,#ddf4ff)",
    accent: "var(--borderColor-accent-emphasis,#0969da)",
  },
  warning: {
    background: "var(--bgColor-attention-muted,#fff8c5)",
    accent: "var(--borderColor-attention-emphasis,#9a6700)",
  },
};

const handledFields = new WeakSet();

const getPullRequest = () => {
  const match = location.pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)/);

  return match && { owner: match[1], repo: match[2], number: Number(match[3]) };
};

const getLogin = () =>
  document.querySelector('meta[name="user-login"]')?.content;

const getTitle = dialog =>
  document
    .getElementById(dialog.getAttribute("aria-labelledby"))
    ?.textContent.trim();

const findReviewBox = () =>
  [...document.querySelectorAll('[role="dialog"]')].find(dialog =>
    DIALOG_TITLES.includes(getTitle(dialog))
  );

const normalizeLineBreaks = text => text.replace(/\r\n?/g, "\n");

const hash = async text => {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );

  return [...new Uint8Array(bytes)]
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
};

const readRecord = key => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

// Holds a hash and not the text, because GitHub's page can read it.
const writeRecord = (key, record) =>
  localStorage.setItem(key, JSON.stringify(record));

// GitHub submits the text it saw in input events, not the text in the box.
const fill = (field, text) => {
  field.value = text;
  field.dispatchEvent(new Event("input", { bubbles: true }));
};

let notice = null;

const hideNotice = () => {
  notice?.remove();
  notice = null;
};

const createButton = ({ label, testId, onClick, isPrimary }) => {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.testid = testId;
  button.textContent = label;
  button.style.cssText = `padding:4px 12px;border:0;border-radius:6px;font:inherit;cursor:pointer;${
    isPrimary
      ? "background:var(--button-primary-bgColor-rest,#1f883d);color:var(--button-primary-fgColor-rest,#fff);font-weight:600"
      : "background:none;color:var(--fgColor-muted,#59636e);text-decoration:underline"
  }`;
  button.addEventListener("click", onClick);

  return button;
};

const createCredit = () => {
  const credit = document.createElement("span");
  credit.style.cssText =
    "margin-left:auto;font-size:11px;color:var(--fgColor-muted,#59636e)";
  const link = document.createElement("a");
  link.href = HOMEPAGE_URL;
  link.target = "_blank";
  link.rel = "noreferrer";
  link.textContent = EXTENSION_NAME;
  link.style.cssText = "color:inherit;text-decoration:underline";
  credit.append("Powered by ", link);

  return credit;
};

const pulse = (element, color) => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  element.animate(
    [
      { boxShadow: `inset 0 0 0 0 ${color}` },
      { boxShadow: `inset 0 0 0 3px ${color}` },
      { boxShadow: `inset 0 0 0 0 ${color}` },
    ],
    { duration: 700, iterations: 2 }
  );
};

// Without a box, the notice floats in the corner of the page.
const showNotice = ({ title, text, tone = "info", buttons = [], box }) => {
  hideNotice();

  const { background, accent } = TONES[tone];
  notice = document.createElement("div");
  notice.dataset.testid = "pending-review-keeper-notice";
  notice.setAttribute("role", tone === "warning" ? "alert" : "status");
  notice.style.cssText = `flex:none;padding:16px;border-left:4px solid ${accent};background:${background};color:var(--fgColor-default,#1f2328);font:14px/1.5 system-ui`;

  const heading = document.createElement("strong");
  heading.textContent = title;
  heading.style.fontSize = "16px";
  const description = document.createElement("div");
  description.textContent = text;
  const actions = document.createElement("div");
  actions.style.cssText =
    "display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px";
  actions.append(...buttons.map(createButton), createCredit());
  notice.append(heading, description, actions);

  if (box) {
    box.append(notice);
  } else {
    notice.style.cssText += `;position:fixed;bottom:16px;left:16px;z-index:2147483647;max-width:400px;border:1px solid ${accent};border-left-width:4px;border-radius:12px;background:var(--bgColor-default,#fff);box-shadow:0 8px 24px rgb(0 0 0 / 30%)`;
    // GitHub can replace the body when it changes pages.
    document.documentElement.append(notice);
  }
  if (buttons.length) pulse(notice, accent);
};

const openSettings = owner =>
  chrome.runtime.sendMessage({ type: "openOptions", owner });

const requestPendingReview = async pullRequest => {
  try {
    return await chrome.runtime.sendMessage({
      type: "fetchPendingReview",
      ...pullRequest,
      login: getLogin(),
    });
  } catch {
    return { isOutdated: true };
  }
};

const handleField = async (field, box) => {
  hideNotice();
  const pullRequest = getPullRequest();
  if (!pullRequest) return;

  const { owner, repo, number } = pullRequest;
  const key = `${RECORD_KEY_PREFIX}${owner}/${repo}/${number}`;
  let isFilled = false;
  let isTurnedOff = false;

  field.addEventListener("input", () => {
    hideNotice();
    const record = readRecord(key);
    // Emptying the box is a choice only once the body has been in it.
    const isEdited = isFilled || !!field.value;
    if (record) writeRecord(key, { ...record, isEdited });
  });

  const isReplaceable = async () => {
    const text = field.value;
    if (!text) return true;
    const textHash = await hash(text);
    const record = readRecord(key);

    return (
      field.value === text && !record?.isEdited && record?.textHash === textHash
    );
  };

  const addToken = () => {
    openSettings(owner);
    window.addEventListener("focus", load, { once: true });
  };

  const muteOwner = () => {
    isTurnedOff = true;
    chrome.runtime.sendMessage({ type: "muteOwner", owner });
    hideNotice();
  };

  const offerToken = () => {
    showNotice({
      title: "Created this review with gh api or another tool?",
      text: `GitHub doesn't show a summary that was saved through its API. Add a token for ${owner}, and it's filled in here.`,
      box,
      buttons: [
        {
          label: "Add token",
          testId: "pending-review-keeper-add-token-button",
          isPrimary: true,
          onClick: addToken,
        },
        {
          label: `Don't ask again for ${owner}`,
          testId: "pending-review-keeper-dont-ask-again-button",
          onClick: muteOwner,
        },
      ],
    });
  };

  const load = async () => {
    if (!field.isConnected) return;

    const loadingTimer = setTimeout(async () => {
      if ((await isReplaceable()) && !isTurnedOff && box.isConnected) {
        showNotice({
          title: "Loading your saved summary…",
          text: "Don't submit yet.",
          box,
        });
      }
    }, LOADING_NOTICE_DELAY_MS);
    const { review, needsToken, error, isOutdated } =
      await requestPendingReview(pullRequest);
    clearTimeout(loadingTimer);

    const body = normalizeLineBreaks(review?.body ?? "");
    const bodyHash = await hash(body);
    if (!(await isReplaceable()) || isTurnedOff) return;

    if (!box.isConnected) {
      if (body || error || isOutdated) {
        showNotice({
          title: "Your saved summary didn't load in time",
          text: "If you submitted the review, the summary is missing.",
          tone: "warning",
          buttons: [
            {
              label: "Dismiss",
              testId: "pending-review-keeper-dismiss-button",
              onClick: hideNotice,
            },
          ],
        });
      }

      return;
    }

    if (!field.isConnected) return;

    hideNotice();
    if (needsToken) {
      offerToken();

      return;
    }
    if (isOutdated) {
      showNotice({
        title: "The extension was updated",
        text: "Refresh the page before you submit, so your saved summary isn't lost.",
        tone: "warning",
        box,
        buttons: [
          {
            label: "Refresh page",
            testId: "pending-review-keeper-refresh-page-button",
            isPrimary: true,
            onClick: () => location.reload(),
          },
        ],
      });

      return;
    }
    if (error) {
      showNotice({
        title: "Couldn't load your saved summary",
        text: `${error} If you saved a summary, submitting now erases it.`,
        tone: "warning",
        box,
        buttons: [
          {
            label: "Open settings",
            testId: "pending-review-keeper-open-settings-button",
            isPrimary: true,
            onClick: addToken,
          },
          {
            label: `Turn off for ${owner}`,
            testId: "pending-review-keeper-turn-off-button",
            onClick: muteOwner,
          },
        ],
      });

      return;
    }
    if (!review) return;

    const record = readRecord(key);
    const wasClearedByUser =
      !field.value &&
      record?.isEdited &&
      record.reviewId === review.id &&
      record.textHash === bodyHash;
    isFilled = true;
    if (wasClearedByUser) return;

    if (field.value !== body) fill(field, body);
    writeRecord(key, {
      reviewId: review.id,
      textHash: bodyHash,
      isEdited: false,
    });
  };

  await load();
};

let isCheckScheduled = false;

const scheduleCheck = () => {
  if (isCheckScheduled) return;
  isCheckScheduled = true;

  requestAnimationFrame(() => {
    isCheckScheduled = false;
    const box = findReviewBox();
    const field = box?.querySelector("textarea");
    if (!field || handledFields.has(field)) return;

    handledFields.add(field);
    handleField(field, box);
  });
};

new MutationObserver(scheduleCheck).observe(document.documentElement, {
  childList: true,
  subtree: true,
});
scheduleCheck();
