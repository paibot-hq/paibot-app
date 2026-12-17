# Bringing people to the site

A loop: measure where visits come from, change one thing, measure again a week later.

## Where it stood (2026-12-17)

- Entrances from outside to tool pages (`tool_views`, beacon only since 2026-11-25): about 20-40 a day, 397 from
  12-01 to 12-17. The 13,000 of November were mostly crawlers counted before the beacon; they are not a drop.
- Most entrances land on developer tools (site-check, linux, code-runner, breaches, browser-ai) and toys (balls,
  random-video, polyhedra). The math book had 14 in three weeks.
- Where the visits came from was not recorded, and articles, the top page and the learn pages were not counted at all.
  Google Analytics (G-5WNRMDB15J) and Search Console have that, outside this repository.
- The pages for the main learner (adults who want to learn AI without confidence in math) are not searchable yet:
  `/ai-ds` and the workshop are noindex until they are published (pull request #289).

## Measuring

`site_entrances` (`src/lib/site-entrances.ts`, counted by `routes/api.view.ts`): per day, page and source (google,
yahoo, bing, x, youtube, qiita, zenn, ai:chatgpt..., another site's host, or direct). Weekly review queries:

```sql
-- entrances by source, last 7 days
SELECT source, SUM(views) v FROM site_entrances WHERE day >= date('now', '+9 hours', '-6 days') GROUP BY source ORDER BY v DESC;
-- landing pages from search, last 7 days
SELECT page, SUM(views) v FROM site_entrances WHERE day >= date('now', '+9 hours', '-6 days')
  AND source IN ('google', 'yahoo', 'bing', 'duckduckgo') GROUP BY page ORDER BY v DESC LIMIT 30;
-- week by week
SELECT strftime('%Y-%W', day) week, SUM(views) v FROM site_entrances GROUP BY week ORDER BY week;
```

Search Console's queries (what people searched, impressions, position) say what to write next; this table says
whether it brought anyone.

## Ideas, most effect first

1. Publish the AI and data science book and the workshop (#289) so search can find them.
2. Write pages for what the main learner searches (AIの数学 どこまで, G検定 勉強法, E資格 数学...), each leading to a
   lesson or the workshop.
3. Post each new lesson or workshop step where learners are (X, Qiita/Zenn, YouTube), and measure it here.
4. Give each page in the sitemap its own last-modified date instead of the build date.
