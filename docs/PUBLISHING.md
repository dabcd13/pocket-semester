# Put Pocket Semester on your GitHub

## Publish the prepared repository

1. On Windows, right-click the supplied ZIP and choose **Extract All**. Open the **pocket-semester** folder containing the README.
2. Try the app by double-clicking **dist/index.html**. For a portfolio walkthrough, choose **Try sample data → AI review → Test a purchase**.
3. Sign in to [GitHub Desktop](https://desktop.github.com/). Choose **File → Add local repository** and select the extracted folder. The prepared ZIP includes its Git history.
4. Select **Publish repository**, enter **pocket-semester**, and choose who can see the code. Clear **Keep this code private** to publish a public portfolio project.
5. Click **View on GitHub** and share the URL. Add your Pages demo to the repository’s **About → Website** field after deployment.

## 3. Optional browser demo

1. On the GitHub repository, go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open **Actions → Publish browser app**, choose the `main` branch and select **Run workflow**.
4. When deployment succeeds, open the link shown by the deployment job. Visitors can choose **Try sample data**.

GitHub Free supports Pages for public repositories. Check your repository visibility and plan before enabling Pages. The workflow publishes only the standalone app in `dist/`.

## 4. Optional Android download

Open **Actions → Verify apps** and select a successful run. Download the **pocket-semester-debug** artifact and unzip it to find the debug APK. A debug APK is for testing. A public Android release needs its own signing and distribution setup.

Official references: [Add an existing project to GitHub](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github) and [configure GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
