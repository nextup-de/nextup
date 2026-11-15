# Connecting GitHub to NextUp (for your GitHub administrator)

About fifteen minutes. When you are done, a project's **Development** tool shows the pull requests, deployments and
security findings of the repository the project links. NextUp only ever **reads**. It never writes to GitHub.

## How it works, and who sees what

Your company creates **its own GitHub App** and installs it on your organisation. NextUp never asks for anyone's personal
token and has no "Sign in with GitHub" step: you create the App, then your NextUp operator enters three values on the
console's Connectors page (steps 5 and 6).

Read this before you choose repositories:

- NextUp reads GitHub **as the App installation**, not as the person looking at the page. Everyone who can open a
  project that links a repository sees that repository's pull requests, deployments and findings, including pull requests
  that no step links, even if they have no GitHub account or no access to the repository on GitHub.
- The App sees **only the repositories you select** when you install it (step 4). Choose them knowingly: linking a
  repository to a project delegates its facts to everyone who reads that project.
- Facts are read when someone opens the page and kept for 60 seconds in memory. NextUp stores none of them.

## 1. Create the App

In your organisation: **Settings → Developer settings → GitHub Apps → New GitHub App.**

- **Name:** for example `NextUp (read-only)`. **Homepage URL:** your NextUp address.
- **Webhook:** switch **Active** off. NextUp does not use webhooks.
- **Where can this App be installed:** *Only on this account*.

## 2. Permissions: read only

Under **Repository permissions** set exactly these to **Read-only**, and nothing else:

| Permission | Used for |
|---|---|
| Metadata | the repository itself (always read-only) |
| Pull requests | pull requests and their reviews |
| Checks | check runs of a pull request |
| Commit statuses | the status checks of a pull request's last commit |
| Deployments | deployments and their status |
| Code scanning alerts | open code-scanning findings |
| Dependabot alerts | open Dependabot findings |

NextUp does **not** read source code, secrets, secret-scanning alerts or issues, and the connection test refuses an App that
holds any write or admin permission.

## 3. Generate a private key and note the App ID

On the App's page, **Generate a private key**: GitHub downloads a `.pem` file. Note the **App ID** at the top of the page.

## 4. Install the App

**Install App** → your organisation → **Only select repositories**, and pick the repositories to show. Afterwards the
address of the installation page ends in a number (`…/settings/installations/12345678`): that is the **Installation ID**.

## 5. Give NextUp the three values

Open `https://<company>.sellux.ch/admin/connectors`, the **GitHub** block (your NextUp operator does this; there is no
redirect or login to GitHub):

1. Enter the **App ID** and the **Installation ID**.
2. Paste the whole `.pem` file into **Private key**. It is stored sealed, never shown again, and the field is empty after saving.
3. **Test connection**: it signs in as the App, finds the installation, checks that the permissions are read-only and counts
   the repositories the App can see.
4. **Save**, then switch GitHub **on**. The Development tool is offered once the connection is on.

## 6. Link a repository

On a project, the Development tool's **Connect a tool** asks for the repository (`owner/name`). Only repositories the App
was installed on can be read; any other answers "no access".

## Rotating the key

Generate a second key on the App's page, paste it into NextUp (Save, with a new key; the App ID stays), then delete the old
key on GitHub. Saving with an empty key keeps the saved one, which is only allowed for the same App. A different App needs
its own key.

## Revoking access

Any of these ends NextUp's access at once, and NextUp shows "no access" instead of old facts:

- **Uninstall the App** on GitHub (Settings → Installed GitHub Apps → Configure → Uninstall), or remove a repository from it.
- Delete the private key on the App's page.
- Ask your NextUp operator to press **Disconnect**, which switches the connection off and removes NextUp's copy of the key.
