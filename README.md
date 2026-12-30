# Navalsig & Bloemfontein News
A GitHub-hosted automated public news feed for Navalsig (priority), Bloemfontein and Mangaung.

## Public channels
- [Live news feed](https://softfarm-cmyk.github.io/navalsig-bloemfontein-news/)
- [Facebook Page](https://www.facebook.com/profile.php?id=61597948815147)
- [Public community group](https://www.facebook.com/groups/1695477861958620/) (administered by the Page)

## Setup
1. Create a **public** GitHub repository (standard Linux GitHub-hosted Actions runners are free for public repositories).
2. Commit this project to the default branch. Enable GitHub Actions. In Settings → Actions → General, enable read/write workflow permission if required by the repository policy.
3. Enable GitHub Pages from the default branch and `/docs` directory, if desired. The feed is `feed.json`; RSS is `feed.xml`.
4. Run the **Navalsig news monitor** workflow manually once. The first scan establishes a baseline and does not publish old stories.
5. Check the Actions run and the feed. The scheduler requests a scan every five minutes, away from the beginning of the hour. GitHub schedules can be delayed or dropped in periods of high load. Public repository inactivity can disable schedules.

## Facebook
Meta discontinued the Facebook Groups API in April 2024. This project therefore uses the supported Page Feed API and includes copy-ready texts for a community group. It does not attempt to automate a Facebook group by simulating a signed-in account.

Keep Page publishing off until the destination is authorised. For automatic Facebook Page posting, configure repository variables:
- `AUTO_PUBLISH`: initially absent or `false`. Set to `true` only after verifying the correct Page and token.
- `FACEBOOK_PAGE_ID`: authorised Page ID.
- `FACEBOOK_GRAPH_VERSION`: a supported Graph API version, default v26.0.

Configure `FACEBOOK_PAGE_ACCESS_TOKEN` as an Actions **secret** (never a variable, file, chat, or commit). Meta app access and Page permissions must be approved. Typical permissions include pages_manage_posts and supporting Page access/read permissions. Ensure the Meta Page access token has the required scope.

Run the **Verify Facebook Page connection** workflow manually first. It makes a read-only Graph API call to confirm the Page token belongs to the correct Page name and configured ID; it does not publish anything. Use only the Page ID returned by the official Graph API, not an assumed profile or business ID. Keep `AUTO_PUBLISH` false until that succeeds and publishing permissions are confirmed. Before each reservation the monitor checks the same identity, and fails safely if a token has expired or points to the wrong Page. The read-only check confirms identity but does not itself prove write permission.

The workflow reserves each eligible item and pushes the reservation before attempting Facebook publishing. A failed or interrupted attempt is not automatically retried, to reduce duplicate posts. Reconcile errors with the Page manually. Only one post per scan with South African daily caps of 12 Navalsig and 6 wider-city stories. Pause by setting AUTO_PUBLISH to false.

## Editorial scope and limitations
The monitor uses two South African Google News RSS searches, which are unofficial search feed endpoints. The feed is not all of the internet: private groups, WhatsApp, non-indexed sources and unindexed mentions are not accessible. Only publicly available eligible headline/source/link combinations appear in the feed; sensitive or unknown-source items retain only hashed deduplication identifiers in the public repository. Keyword filters are not independent fact-checking. The scope and allowlist are in `src/rules.js`. The system does not copy full articles or create fictional summaries, and it attributes the original source with a link (which may route through Google News).

The public dashboard links directly to both Facebook destinations. Use “Copy for Facebook group” and share selected stories manually. The public dashboard and RSS can be used by readers and by the group administrator to manually share news. No private data or credentials belong in the public repo.

## Tests
Run `npm test` under Node.js 24. Unit tests use simulated feeds and simulated Facebook responses; live source connectivity and the real Meta Page integration must be tested after deployment.

Official references: 
- https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
- https://docs.github.com/en/actions/concepts/billing-and-usage
- https://developers.facebook.com/docs/graph-api/reference/page/feed/
