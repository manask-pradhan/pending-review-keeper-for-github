# Privacy policy

Last updated: 28 December 2026

Pending Review Keeper for GitHub fills GitHub's review box with the summary of your own pending review. It uses data only
for that. The developer has no server and never receives any of your data.

## What it stores

- **GitHub tokens and the owner names you save them for.** A classic token is saved with your GitHub username
  instead. They stay in your browser profile, unencrypted, and the script that runs on GitHub's pages can't read them.
- **The owners you turned the extension off for,** with "Don't ask again" or "Turn off". They're kept with the tokens.
- **A small record for each pull request where it filled in a summary:** the review's ID, a hash of the summary, and
  whether you edited the text. It's kept in the browser's storage for `github.com` and doesn't hold the summary itself.

## What it reads and sends

When you open the review box on a pull request, the extension reads your GitHub username from the page. It then sends
the owner's token, or your classic token if the owner has none, with the repository's owner and name and the pull
request's number to GitHub's API at `api.github.com`. GitHub returns your username and your pending review, and the
extension puts the summary in the box.

When you save a token, the extension uses it to ask GitHub which account it belongs to, which private repositories it
reaches, and whether it can read pull requests in one of them. For a classic token, it asks only for the account and the
token's scopes. It shows you the result, and of those answers it stores only the username for a classic token.

Nothing is sent anywhere else. There are no analytics, ads or trackers, and no data is sold or shared.

GitHub handles the data it receives under its own
[privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

## How to delete it

- **Tokens:** click **Remove** in the extension's settings, or uninstall the extension. You can also revoke a token in your
  GitHub settings.
- **Owners you turned off:** click **Turn on** in the extension's settings, or uninstall the extension.
- **Records:** clear the site data for `github.com` in your browser. This also signs you out of GitHub.

## Questions

[Open an issue](https://github.com/manask-pradhan/pending-review-keeper-for-github/issues/new). Never include a token.
