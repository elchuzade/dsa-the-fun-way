# Showing the game at elchuzade.com/dsa-the-fun-way

**Done on 28 Dec 2026:** the portfolio (Vercel project `elchuzade`) has the rewrite
and owns the domain. The steps below are kept for reference.

The game is its own Vercel project, `dsa-the-fun-way`, in the team
`elchuzade-gmailcoms-projects`. It is deployed and updated separately with
`sh deploy.sh`, and always lives at https://dsa-the-fun-way.vercel.app/dsa-the-fun-way

The portfolio only needs to pass that path through.

1. Put this in `vercel.json` in the root of the portfolio (merge it if the file exists):

```json
{
  "rewrites": [
    { "source": "/dsa-the-fun-way", "destination": "https://dsa-the-fun-way.vercel.app/dsa-the-fun-way" },
    { "source": "/dsa-the-fun-way/:path*", "destination": "https://dsa-the-fun-way.vercel.app/dsa-the-fun-way/:path*" }
  ]
}
```

2. Deploy the portfolio to its own Vercel project in the same team, and check
   `/dsa-the-fun-way` on its `.vercel.app` address.

3. Only then move the domain. (It was attached to the game's project until
   the portfolio was ready.)

```bash
vercel domains add elchuzade.com <portfolio-project> --force --scope elchuzade-gmailcoms-projects
```

Notes for the portfolio:

- Link to the game as `/dsa-the-fun-way`. Do not create a page or folder with
  that name in the root: files win over rewrites. `projects/dsa-the-fun-way.html` is fine.
- The game is 3D only now.
- Nothing changes in Cloudflare.
- Clicks are only counted on elchuzade.com, not on the `.vercel.app` address.
- Every room has its own address, such as `/dsa-the-fun-way/two-sum-sorted-array`.
  The rewrite above passes those through, but not with a slash at the end (404).
  To allow that too, use `/dsa-the-fun-way/:path(.*)` as the last `source` and
  `https://dsa-the-fun-way.vercel.app/dsa-the-fun-way/:path` as its `destination`,
  and try it on a preview first.
