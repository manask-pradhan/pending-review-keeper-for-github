# Pending Review Keeper for GitHub

A Chrome extension that keeps the summary of your pending GitHub review from being lost.

You can create a pending review through GitHub's API, for example with `gh` or an AI coding agent, then check it in the
browser before you submit it. GitHub shows the inline comments, but leaves the summary box empty. If you submit it like
that, [the saved summary is erased](https://github.com/orgs/community/discussions/213044).

This extension fills the "Finish your review" box with the saved summary, so you can read it, edit it and submit it as
usual.

## Install

1. Download `pending-review-keeper.zip` from the [latest release](https://github.com/manask-pradhan/pending-review-keeper-for-github/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the unzipped
   `pending-review-keeper` folder. Keep it there, because the browser loads the extension from that folder.
3. [Create a fine-grained token](https://github.com/settings/personal-access-tokens/new) for each owner (organization or
   user) whose pull requests you review. Give it only **Pull requests: Read-only** and an expiry date.
4. Open the extension's **Details → Extension options** and save each token with its owner's name.
5. Refresh the GitHub tabs that are already open.

## Update

1. Download the zip from the [latest release](https://github.com/manask-pradhan/pending-review-keeper-for-github/releases/latest) and unzip it.
2. Replace the old `pending-review-keeper` folder with the new one, in the same place, so your tokens stay saved.
3. Click the reload icon on `chrome://extensions` and refresh GitHub.

To hear about new versions, click **Watch → Custom → Releases** on the repository's page.

## How it behaves

- Text you typed or edited is left alone. If the box still has an older summary that the extension filled in, it's
  updated to the latest one.
- If you clear the box, it stays empty until the saved summary changes or you start a new review.
- A notice tells you when the summary is still loading or couldn't be loaded.
- If GitHub renames the box, the extension stops filling it and shows no notice.

## Privacy and security

- It runs only on `github.com` and asks only `api.github.com`. The policy in `manifest.json` makes Chrome block every
  other address for the parts that can read the tokens.
- It only reads: it never submits or changes a review.
- It has no analytics, no dependencies and no remote code.
- Tokens are stored unencrypted in your browser profile. The script that runs on GitHub's pages can't read them.
- The extension keeps a hash of the summary it filled in, not the text. GitHub itself keeps the box's text as a draft.

The [privacy policy](PRIVACY.md) lists everything that the extension stores and sends.

## Development

You need Chrome, Node.js 24 or later and Yarn 1. The extension is plain JavaScript, so there's no build step.

| Path                | What it does                                                 |
| ------------------- | ------------------------------------------------------------ |
| `manifest.json`     | Where the extension runs and what it can access              |
| `src/content.js`    | Runs on GitHub, fills the review box and shows the notices   |
| `src/background.js` | Reads the token and asks GitHub's API for the pending review |
| `src/options.*`     | The settings page, where the tokens are saved                |
| `src/icons/`        | The icon. The PNG files are made from the SVG files          |
| `playwright-tests/` | The Playwright test                                          |

### Try a change

1. Clone this repository and install the extension as above, but pick the cloned folder in **Load unpacked**. Add a token
   for a repository you can test in.
2. Create a pending review with a summary:

   ```sh
   gh api repos/<owner>/<repo>/pulls/<number>/reviews -f body="Testing the review summary"
   ```

3. Click the reload icon on `chrome://extensions`, refresh the pull request and open the review box.

### Run the test

One Playwright test covers the main flow. It loads the extension in a separate Chromium, with a copy of GitHub's review
box and stand-in API answers, so it needs no token and sends nothing to GitHub.

```sh
yarn install
yarn playwright install chromium
yarn playwright:run
yarn lint
yarn format
```

## Contributing

Bug reports and pull requests are welcome. Work on a branch: `yarn install` adds Git hooks that block commits and pushes
to `main`. Before you open a pull request, run the test, the linter and the formatter. Never put a token in an issue, a
screenshot or a commit.

## Author

Made by [Manas Kumar Pradhan](https://github.com/manask-pradhan).

## License

[MIT](LICENSE). This project isn't affiliated with or endorsed by GitHub.
