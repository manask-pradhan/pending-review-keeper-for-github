const DIALOG_TITLES = ["Finish your review", "Finish your comments"];
const RECORD_KEY_PREFIX = "pending-review-keeper:";
const LOADING_NOTICE_DELAY_MS = 500;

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
  notice?.element.remove();
  notice = null;
};

const showNotice = (text, { box, button } = {}) => {
  hideNotice();

  const element = document.createElement("div");
  element.setAttribute("role", "alert");
  element.style.cssText =
    "position:fixed;bottom:16px;left:16px;z-index:2147483647;max-width:360px;" +
    "padding:12px 16px;border-radius:6px;background:#9a6700;color:#fff;font:14px/1.5 system-ui";
  element.append(text);

  if (button) {
    const buttonElement = document.createElement("button");
    buttonElement.textContent = button.label;
    buttonElement.style.cssText =
      "display:block;margin-top:4px;background:none;border:0;padding:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer";
    buttonElement.addEventListener("click", button.onClick);
    element.append(buttonElement);
  }

  // GitHub can replace the body when it changes pages.
  document.documentElement.append(element);
  notice = { element, box };
};

const hideNoticeOfClosedBox = () => {
  if (!notice?.box || notice.box.isConnected) return;

  const { element } = notice;
  notice = null;
  // Clicking Settings closes the box first, so the button has to outlive it.
  setTimeout(() => element.remove(), 1000);
};

const openSettings = () => chrome.runtime.sendMessage({ type: "openOptions" });

const requestPendingReview = async pullRequest => {
  try {
    return await chrome.runtime.sendMessage({
      type: "fetchPendingReview",
      ...pullRequest,
      login: getLogin(),
    });
  } catch {
    return { error: "Refresh the page and try again.", isOutdated: true };
  }
};

const handleField = async (field, box) => {
  hideNotice();
  const pullRequest = getPullRequest();
  if (!pullRequest) return;

  const { owner, repo, number } = pullRequest;
  const key = `${RECORD_KEY_PREFIX}${owner}/${repo}/${number}`;
  let isFilled = false;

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

  const loadingTimer = setTimeout(async () => {
    if ((await isReplaceable()) && box.isConnected) {
      showNotice("Loading the saved review summary. Don't submit yet.", {
        box,
      });
    }
  }, LOADING_NOTICE_DELAY_MS);
  const { review, error, isOutdated } = await requestPendingReview(pullRequest);
  clearTimeout(loadingTimer);

  const body = normalizeLineBreaks(review?.body ?? "");
  const bodyHash = await hash(body);
  if (!(await isReplaceable())) return;

  if (!box.isConnected) {
    if (body || error) {
      showNotice(
        "The review box closed before its saved summary loaded. If you submitted the review, the summary is missing.",
        { button: { label: "Dismiss", onClick: hideNotice } }
      );
    }

    return;
  }

  if (!field.isConnected) return;

  hideNotice();
  if (error) {
    showNotice(
      `Couldn't load the saved review summary. ${error} If you have one, submitting now loses it.`,
      {
        box,
        button: !isOutdated && { label: "Settings", onClick: openSettings },
      }
    );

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

let isCheckScheduled = false;

const scheduleCheck = () => {
  if (isCheckScheduled) return;
  isCheckScheduled = true;

  requestAnimationFrame(() => {
    isCheckScheduled = false;
    hideNoticeOfClosedBox();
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
