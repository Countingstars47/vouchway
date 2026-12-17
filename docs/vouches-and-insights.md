# Vouches and Showcase Insights (Module 3, Member 3)

Both use only the common workflows (login, verified referrers, company list) and
the project showcase. No other member's feature is needed.

## Vouches

| Who | Page | Can do |
| --- | --- | --- |
| Job seeker | `/showcase/vouches` | Search verified referrers by name or company, ask them to vouch for a published project or a skill, withdraw a waiting request, hide or show an accepted vouch |
| Verified referrer | `/vouches` (dashboard card "Vouch requests") | Accept with how they know the seeker and up to 300 characters, or decline |

Accepted vouches appear on `/u/<username>` with a "Verified employee at [Company]"
badge. They disappear if the referrer is suspended or no longer verified.

Limits: 3 waiting requests per seeker, 10 vouches per referrer per calendar month
(Bangladesh time). Both are enforced by the database, not only by the page.

## Showcase Insights

`/showcase/insights`: visits in the last 7 and 30 days compared with the period
before, a chart of the last 8 weeks (logged in / not logged in), and the verified
referrers who visited.

- The seeker's own visits are not counted.
- The same visitor counts once per half hour.
- The login token is kept per browser tab, so a signed-in visitor who opens the
  link in a brand-new tab is counted as "not logged in". To show up as a verified
  referrer, they sign in and open the link in that same tab (or use "View
  showcase" on a vouch request).

## API

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/vouches/referrers?q=` | Job seeker |
| GET, POST | `/api/vouches` | Job seeker |
| PATCH | `/api/vouches/:id/visibility` | Job seeker |
| DELETE | `/api/vouches/:id` | Job seeker (waiting or declined only) |
| GET | `/api/vouches/inbox` | Verified referrer |
| POST | `/api/vouches/inbox/:id/accept`, `/decline` | Verified referrer |
| POST | `/api/showcase/:username/visit` | Anyone |
| GET | `/api/insights` | Job seeker |

Server code is in `server/src/features/showcase/`, pages in `client/src/showcase/`.

## Demo steps

1. Referrer: register, then an admin approves the account.
2. Seeker: publish a project at `/showcase`, then **Vouches**: search, choose, send.
3. Referrer: **Vouch requests** on the dashboard, **View showcase**, then **Accept and write**.
4. Open the share link in a private window: the vouch and badge show.
5. Seeker: hide the vouch and reload the public page.
6. Seeker: **Showcase insights**: the private-window visit and the referrer's visit are counted.
