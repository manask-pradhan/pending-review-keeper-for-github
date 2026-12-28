# Pending Review Keeper for GitHub

A Chrome extension that keeps the summary of your pending GitHub review from being lost.

You can create a pending review through GitHub's API, for example with `gh` or an AI coding agent, then check it in the
browser before you submit it. GitHub shows the inline comments, but leaves the summary box empty. If you submit it like
that, [the saved summary is erased](https://github.com/orgs/community/discussions/213044).

This extension fills the "Finish your review" box with the saved summary, so you can read it, edit it and submit it as
usual.

## Set it up

You need Chrome or another Chromium browser, such as Brave.

### 1. Install the extension

1. Download `pending-review-keeper.zip` from the [latest release](https://github.com/manask-pradhan/pending-review-keeper-for-github/releases/latest) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped `pending-review-keeper` folder. The extension's settings open in a new
   tab.

Keep the folder where it is. The browser loads the extension from there, and moving it means setting it up again.

### 2. Add a token

The extension needs a token to find your pending review. Do this once for each owner (organization or user) whose pull
requests you review.

1. Go to the settings tab that opened. To open it later, click the extension's icon in the toolbar or in the
   **Extensions** menu.
2. Enter the owner's name, for example `octocat` for `github.com/octocat/hello`.
3. Click **Create token on GitHub**. The owner, the permission and a 90-day expiry date are filled in for you.
4. On GitHub, choose the repositories under **Repository access**, and check that **Pull requests** is **Read-only**.
5. Click **Generate token** and copy it. GitHub shows it only once.
6. Paste it in the extension's settings and click **Save token**. The extension checks the token before it saves it.

An organization may have to approve the token before it works for its private repositories.

#### If you can't use that token

GitHub doesn't let fine-grained tokens reach repositories where you're an outside collaborator, or a collaborator on
another user's private repository. An organization may also not approve yours. You can use one classic token instead. It
belongs to your account, so you add it only once, and the extension uses it for every owner without their own token:

1. In the settings, open **Outside collaborator, or can't get approval?** and click **Create classic token on GitHub**.
   The `repo` scope and a 90-day expiry date are selected for you.
2. Click **Generate token** and copy it. If an organization uses single sign-on, authorize the token for it under
   **Configure SSO**.
3. Paste it under **Paste the classic token** and click **Save classic token**.
4. If you saved a token for an owner and it doesn't work there, remove it under **Saved tokens**, because it's used
   first.
5. If you turned the extension off for an owner before, turn it on again under **Turned off**.

An organization can block classic tokens. If one does, the review box shows a warning, where you can turn the extension
off for that owner.

A classic token is much more powerful: it can read every repository you can open and change every one you can write to.
If you're an admin, it can also manage webhooks and teams. The extension only reads your pending review, but use a
fine-grained token wherever you can.

### 3. Refresh GitHub

Refresh the GitHub tabs that were already open.

## Use it

1. Create a pending review with a summary. Leaving out `event` keeps it pending:

   ```sh
   gh api repos/<owner>/<repo>/pulls/<number>/reviews -f body="My review summary"
   ```

2. Open the pull request and click **Submit review**. The box already has your summary.
3. Edit it if you want, choose **Comment**, **Approve** or **Request changes**, and submit.

## Update it

1. Download the zip from the [latest release](https://github.com/manask-pradhan/pending-review-keeper-for-github/releases/latest) and unzip it.
2. Replace the old `pending-review-keeper` folder with the new one, in the same place, so your tokens stay saved.
3. Click the reload icon on `chrome://extensions` and refresh GitHub.

To hear about new versions, click **Watch → Custom → Releases** on the repository's page.

## How it behaves

- Text you typed or edited is left alone. If the box still has an older summary that the extension filled in, it's
  updated to the latest one.
- If you clear the box, it stays empty until the saved summary changes or you start a new review.
- The review box tells you when the summary is still loading or couldn't be loaded.
- If there's no token for an owner, the box offers to add one. There, or when a summary couldn't be loaded, you can turn
  the extension off for that owner. You can turn it on again in the settings.
- If GitHub renames the box, the extension stops filling it and shows no notice.

## Privacy and security

- It runs only on `github.com` and asks only `api.github.com`. The policy in `manifest.json` makes Chrome block every
  other address for the parts that can read the tokens.
- It only reads: it never submits or changes a review, even with a classic token that could.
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
| `playwright-tests/` | The Playwright tests                                         |

### Try a change

1. Clone this repository and set up the extension as above, but pick the cloned folder in **Load unpacked**. Add a token
   for a repository you can test in.
2. Create a pending review there, as in [Use it](#use-it).
3. Click the reload icon on `chrome://extensions`, refresh the pull request and open the review box.

### Run the tests

The Playwright tests cover the main flow and the classic token. They load the extension in a separate Chromium, with a
copy of GitHub's review box and stand-in API answers, so they need no token and send nothing to GitHub.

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

If your change affects the extension itself, raise `version` in `manifest.json` by [semantic versioning](https://semver.org)
and add the matching label, `patch`, `minor` or `major`. Merging publishes that version as a release.

## Author

Made by [Manas Kumar Pradhan](https://github.com/manask-pradhan).

## License

[MIT](LICENSE). This project isn't affiliated with or endorsed by GitHub.
