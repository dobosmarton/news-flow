# News Flow — Project Requirements

## Problem Statement

Opening multiple websites every day to stay informed is time-consuming and cognitively overwhelming. The goal of this project is to automate news collection, apply AI-powered relevance scoring, and produce a single, prioritised daily digest — so the most important stories surface without manual effort.

---

## Core Philosophy: Signal Over Noise

**The primary job of News Flow is to protect the user's attention, not fill it.**

The target audience is busy people who don't have time to browse every channel but want a tight information package that helps them navigate Tech & AI. This shapes every product decision:

- If nothing truly interesting happened today, **0 articles is the correct output.** An empty digest is a success, not a failure.
- The pipeline must actively work to keep the bar high. It is better to miss a mediocre story than to surface a boring one.
- Relevance is personal and evolving. The system should get sharper over time, not stay static.
- Every section of the digest must earn its place. No filler, no padding, no "here's what you might have missed" catch-all dumps.

---

## Scope: v1 Focus

**v1 focuses exclusively on Tech & AI.** Other domains (Business & Finance, Science & Research, World News & Politics) are noted as future expansion but are out of scope until the core loop is validated.

Tech & AI covers: artificial intelligence, machine learning, software engineering, developer tools, open-source projects, startup launches, product releases, hardware, and the tech industry broadly.

---

## Goals

- Aggregate Tech & AI content from multiple sources and formats automatically each day
- Score and rank items by relevance to the user's configured interests using AI
- Surface a maximum of 10–20 items per day across all formats, ruthlessly filtered for quality
- Learn from engagement signals over time to continuously sharpen ranking
- Introduce controlled topic experiments to discover new areas of interest
- Deliver the digest through a web app with built-in engagement tracking
- Stay within a total monthly budget of $10–20 (AI + infrastructure + APIs + SaaS)

---

## Budget Constraint

**Total cap: $10–20/month** across all services combined. This is a hard constraint that shapes every infrastructure and API decision.

| Category | Notes |
|---|---|
| AI inference | Use a cost-efficient model tier (e.g. Haiku-class) for bulk scoring; reserve stronger models for experiment evaluation only |
| News APIs | Prefer free tiers (HackerNews, GDELT, RSS) as primary; a single paid API is acceptable if it fits the budget |
| Infrastructure | Serverless / cron-based hosting preferred over always-on servers |
| Twitter access | User's own connected account — no paid API tier required |
| Media sources | YouTube and Spotify via user's connected accounts; book data via free APIs (Open Library, Google Books) |

If a combination of services would push above $20/month, the more expensive option is dropped or replaced with a free alternative.

---

## Pipeline Architecture

News Flow is built as a **scheduled pipeline** with LLM calls at specific steps. The pipeline runs on a daily cron, fans out across all configured fetchers in parallel, scores items with an LLM, and writes a ranked digest. Steps are deterministic and independently testable; LLMs are used where natural-language judgement is required (scoring, summarisation, topic proposal), not for control flow.

### Pipeline Modules

| Module | Purpose | LLM? |
|---|---|---|
| `rss_fetcher` | Fetch and parse RSS/Atom feeds from configured sources | No |
| `web_scraper` | Scrape headline lists from specific URLs | No |
| `news_api` | Query news APIs (NewsAPI, HackerNews API, GDELT, etc.) | No |
| `social_signals` | Pull Reddit/HackerNews upvote and comment counts as quality signals | No |
| `twitter_signal` | Scrape trend and sentiment data via the user's connected Twitter account | No |
| `youtube_fetcher` | Fetch new videos and shorts from the user's subscriptions and relevant channels | No |
| `podcast_fetcher` | Fetch new episodes from the user's Spotify subscriptions and configured RSS feeds | No |
| `book_fetcher` | Detect newly published books from relevant authors and publishers | No |
| `email_fetcher` | Connect to Gmail, identify newsletters, extract embedded articles | Yes (extraction) |
| `deduplicator` | Detect and collapse stories covering the same event (URL/headline + embedding similarity) | No |
| `scorer` | Summarise each item and assign a relevance score (1–10) regardless of format | Yes (per item) |
| `engagement_store` | Read and write the user's engagement history |  No |
| `experiment_manager` | Propose, track, and evaluate experimental topics on a schedule | Yes (proposal step) |
| `digest_writer` | Render the final ranked list into the web app digest view | No |

All fetchers run in parallel each day with per-source timeouts and retries; a failing source degrades gracefully and does not block the rest of the pipeline. Scoring fans out across items with a bounded concurrency limit. On days where no items clear the quality bar, the pipeline writes an empty digest — this is valid and expected behaviour.

---

## Topics & Interest Configuration

The user's interests within Tech & AI are configured as a list of **interest profiles** in `config.yaml`. Each profile has a name, a set of keywords/descriptions, and a base weight.

Example:
```yaml
interests:
  - name: AI Research
    keywords: [LLM, transformer, fine-tuning, alignment, benchmark, paper]
    weight: 1.0
  - name: Developer Tools
    keywords: [IDE, CLI, open source, SDK, API, framework, library]
    weight: 0.8
  - name: AI Products
    keywords: [ChatGPT, Claude, Gemini, product launch, pricing, availability]
    weight: 0.9
```

The `scorer` module uses these profiles when generating relevance scores. Weights are adjusted over time by the engagement learning system. The scoring prompt itself is internal and not user-editable.

---

## Data Sources

News is collected using a rolling time window — not a fixed 24-hour cutoff. The window size is configurable (default: 48 hours) so that important stories published late the previous day are not missed.

| Source Type | Notes |
|---|---|
| **News APIs** | NewsAPI, HackerNews API, GDELT, or similar — free tiers preferred |
| **RSS / Atom feeds** | Subscribe to specific publications and blogs |
| **Web scraping** | Scrape headline lists from specific URLs defined in `sources.yaml` |
| **Reddit / HN signals** | Upvote and comment counts as quality and trending signals |
| **Twitter / X** | Sentiment and trend signals via the user's own connected account |

The list of specific feeds, URLs, subreddits, and API keys is maintained in `sources.yaml`.

### Twitter / X as a Trend & Sentiment Layer

Twitter is treated differently from every other source. Individual tweets are **not** surfaced as standalone news items — the goal is to capture **what the tech community is collectively paying attention to right now**.

**Access method:** The user connects their own Twitter/X account to the app. The app scrapes or reads the account's home timeline, following list, and bookmarks — no paid API tier required. This approach scopes the signal to accounts the user already follows or has curated, making it immediately relevant.

**What it captures:**

- **Trending topics** within the user's Tech & AI network
- **High-engagement posts** from key actors (researchers, founders, engineers) — surfaced as brief references, not full quotes
- **Sentiment signal** per topic cluster: excited, sceptical, alarmed, or just discussing something new
- **Article links shared at scale** — URLs circulating widely are flagged and fed into the main ranking pipeline as a strong engagement signal

**What it does not do:**

- Surface individual tweets as digest items
- Quote tweet text verbatim (a short paraphrase for context is acceptable)
- Require a paid Twitter/X API subscription

**Graceful degradation:** If the Twitter scrape fails or the user has not connected an account, the Pulse section is silently omitted. The rest of the pipeline is unaffected.

**Output in the digest** (only shown when there is meaningful signal):

```markdown
## 📡 Tech Pulse
_Sentiment snapshot from your Twitter network — May 8, 2026_

**Trending in your network:** context window scaling, AI coding agents
**Mood:** Mostly excited around new open-weight model releases; some scepticism about benchmark validity.
**Worth noting:** A thread by @karpathy on training efficiency got significant traction — links to [this paper](url).
**Widely shared:** [Article Title](url) — circulating across many accounts today.
```

---

## Media Formats

News Flow is not limited to articles. The digest includes content across multiple formats — each with its own fetching strategy, cadence, and display treatment. All formats go through the same `scorer` step and compete for space in the same quality-gated digest.

The guiding principle for non-article formats is the same as for news: **only surface it if it genuinely stands out.** A new podcast episode from a show the user follows is not automatically worth including — it has to be on a topic that scores well against their interest profiles.

### Format: YouTube Videos

**What qualifies:** New videos or shorts published within the rolling window from channels the user subscribes to, or from a configured list of high-signal Tech & AI channels (e.g. researchers publishing talk recordings, technical deep-dives, conference keynotes).

**Access method:** The user connects their YouTube account via OAuth. The `youtube_fetcher` tool reads the user's subscription feed using the YouTube Data API (free tier). No paid access required for subscription data.

**What gets scored:** The video title, channel name, description snippet, and view/like velocity are passed to `scorer`. The pipeline does not watch the video — it scores based on metadata and the channel's established relevance signal.

**Display in the digest:** Videos appear inline with other content, labelled with a `▶ Video` tag. Duration is shown so the user can judge time commitment.

```markdown
- ▶ **[Video Title](url)** · 28 min · YouTube · #AI-Research
  > One-sentence description of what the video covers.
```

### Format: Podcast Episodes

**What qualifies:** New episodes from shows the user follows on Spotify or from podcast RSS feeds added manually. Long-form interview shows, technical deep-dives, and research discussions are high signal for this audience.

**Access method:** The user connects their Spotify account via OAuth. The `podcast_fetcher` tool reads the user's followed shows and fetches recent episodes. For shows not on Spotify, episode discovery falls back to the show's RSS feed.

**What gets scored:** Episode title, show name, guest names (if parseable from title or description), description, and episode length. The pipeline does not transcribe audio — it scores based on metadata only.

**Cadence note:** Podcast episodes are less time-sensitive than news. A strong episode published 3–4 days ago is still worth surfacing. The rolling window for podcasts is extended to 7 days (configurable separately from the news window).

**Display in the digest:**

```markdown
- 🎙 **[Episode Title](url)** · 1h 12min · The TWIML AI Podcast · #AI-Research
  > One-sentence description of what the episode covers.
```

### Format: Books

**What qualifies:** Newly published or recently announced books from respected figures in Tech & AI — researchers, practitioners, founders, or well-regarded authors in the space. A book by a known expert in a topic the user cares about is a strong signal worth surfacing. Reprints, textbooks, and heavily promotional titles are deprioritised.

**Access method:** No user account connection required. The `book_fetcher` tool polls free book data sources:

- **Google Books API** (free) — search by subject, author, or publication date
- **Open Library API** (free) — open dataset of book metadata
- **Publisher RSS feeds** — O'Reilly, MIT Press, Manning, and similar technical publishers offer new-release feeds

**What gets scored:** Title, author, publisher, publication date, subject tags, and a short description. The pipeline checks whether the author is associated with known Tech & AI topics before scoring.

**Cadence note:** Books are even less time-sensitive than podcasts. The book rolling window is 30 days (configurable). The same book will not appear in the digest more than once.

**Display in the digest:**

```markdown
- 📖 **[Book Title](url)** · Author Name · O'Reilly · Published May 2026 · #AI-Research
  > One-sentence description of what the book covers and why it matters.
```

### Connected Accounts Summary

| Service | Purpose | Auth method | Cost |
|---|---|---|---|
| Twitter / X | Trend & sentiment layer | User connects own account | Free |
| YouTube | Video subscription feed | OAuth (YouTube Data API) | Free tier |
| Spotify | Podcast subscription feed | OAuth (Spotify Web API) | Free tier |
| Gmail | Newsletter content extraction | OAuth (Gmail API) | Free tier |
| Books | New releases from key authors | Public APIs (no auth) | Free |

All account connections are optional. If a connection is missing or fails, that format is simply excluded from the digest for that day. The user manages connected accounts from the web app settings panel.

### Format: Email Newsletters

Newsletters are one of the richest sources of curated Tech & AI content — many of the best writers and researchers publish exclusively or primarily via email. Rather than asking the user to re-subscribe to RSS feeds they already receive as email, the app reads directly from their Gmail inbox.

**Access method:** The user connects their Gmail account via OAuth (Gmail API, free tier). The `email_fetcher` tool reads emails in read-only mode — it never sends, deletes, moves, or modifies anything in the user's mailbox.

**Newsletter identification:** The tool identifies newsletters using a combination of signals:
- Sender patterns typical of newsletter services (Substack, Beehiiv, ConvertKit, Mailchimp, etc.)
- Presence of an unsubscribe header (`List-Unsubscribe`)
- A user-managed allowlist of trusted sender addresses or domains in `sources.yaml`
- A denylist to exclude senders the user wants ignored (promotional, transactional, etc.)

Only emails that pass the newsletter filter are processed. Personal email is never read or scored.

**What gets extracted:** For each qualifying newsletter the tool extracts the article titles, links, and summary blurbs embedded in the email body. Many newsletters are themselves curated digests — the pipeline unpacks these and scores each linked story individually, not the newsletter as a whole. A single newsletter email may contribute several scored items to the digest, or zero if none clear the relevance bar.

**Privacy note:** Email content is processed locally or via the configured AI inference endpoint. Raw email bodies are never stored persistently — only extracted article metadata (title, URL, summary snippet) is written to the item pool for scoring.

**Display in the digest:** Newsletter-sourced items appear with the newsletter name as the source, so the user knows where it came from:

```markdown
- **[Article Title](url)** · The Batch (newsletter) · #AI-Research
  > One-sentence AI summary.
```

---

## Prioritisation & Filtering

The scoring pipeline is designed to be conservative — it would rather drop a borderline story than include a weak one.

1. Fetch raw articles and headlines from all configured sources using the rolling time window
2. Deduplicate stories covering the same event (by URL similarity and headline overlap)
3. For each unique story, `scorer` generates a one-sentence summary and a relevance score (1–10) against the user's interest profiles and engagement-adjusted weights
4. Stories scoring below the threshold are dropped without logging
5. The remaining stories are sorted by score; the digest is capped at 20 articles total (5 Top Stories + up to 15 in More to Read)
6. If fewer than the cap clear the bar, the digest is shorter — possibly empty
7. Experimental topic stories are injected in their own section if an active experiment has meaningful content
8. Twitter Pulse is appended if the signal is meaningful
9. The digest is written to the web app

---

## Engagement Learning

The pipeline tracks how the user interacts with the digest and uses this to gradually adjust ranking over time.

### What gets tracked

Each article in the digest has a unique ID. Engagement is captured through the web app:

- **Click / open** — user clicks through to the article
- **Explicit rating** — 👍 / 👎 buttons inline in the web app
- **Implicit skip** — if an article appears repeatedly (across rolled-up window) and is never clicked, its topic weight is slightly reduced

Engagement events are written to `engagement_store` with: article ID, topic tag, interest profile matched, score at time of display, and the engagement action.

### How it adjusts ranking

After each digest cycle:

- Profiles with consistently high engagement → weight nudged up (max 1.5)
- Profiles with consistently low engagement → weight nudged down (min 0.3)
- Adjustments are small and gradual (±0.05 per cycle) to avoid overreacting to a single day
- Weight changes are logged with a brief explanation for transparency

The user can inspect or manually override weights at any time via `config.yaml` or the web app settings panel.

---

## Topic Experiments

The `experiment_manager` autonomously proposes and runs **experimental topics** — sub-areas within Tech & AI that differ from established interests — to discover things the user might want to follow.

### How experiments work

1. **Autonomous proposal**: Every 7 days, a scheduled job scans the recent item pool with a single LLM call for emerging topics not covered by existing interest profiles. It proposes 1–2 experiments automatically, without asking for permission first, and begins the trial immediately.
2. **Trial period**: Experimental stories appear in a `🧪 Try Something New` section for a 5-day window.
3. **Measurement**: Impressions, clicks, and ratings on experimental stories are tracked separately from the main feed.
4. **Evaluation**: At the end of the trial:
   - Positive engagement (above 25% engagement rate) → the experiment is marked `pending_promotion`. The user must confirm via the web app before it is added permanently.
   - Neutral or negative engagement → the experiment is quietly retired and logged.
5. **No auto-promotion**: Experiments are proposed and run autonomously, but a topic cannot be promoted to the permanent interest list without explicit user confirmation.

### Experiment state

Persisted in `experiments.json`:
```json
{
  "id": "exp_001",
  "topic": "Robotics & Embodied AI",
  "keywords": ["robot", "humanoid", "embodied", "physical AI"],
  "started": "2026-05-08",
  "trial_days": 5,
  "impressions": 12,
  "engagements": 4,
  "status": "active"
}
```
Status values: `active` | `pending_promotion` | `promoted` | `retired`

---

## Output & Delivery

The digest is delivered as a **web app** — a lightweight, browser-based daily view. There is no email or Notion delivery in v1.

The web app provides:
- The daily digest view (rendered from the pipeline's output)
- Click-through tracking and 👍 / 👎 rating controls
- A settings panel for managing interest profiles and reviewing experiment history
- A connection flow for linking the user's Twitter/X account

### Digest structure

All content types — articles, videos, podcasts, books — are scored on the same 1–10 scale and can appear in any section. Format tags (`▶ Video`, `🎙 Podcast`, `📖 Book`) make it easy to scan at a glance.

```markdown
# News Digest — YYYY-MM-DD

## 🔥 Top Stories
_(scored 8–10, max 5 — any format)_

1. **[Article Title](url)** — `score: 9/10` · Source · #AI-Research
   > One-sentence AI summary.

2. ▶ **[Video Title](url)** — `score: 8/10` · 28 min · YouTube · #AI-Research
   > One-sentence description.

## 📰 More to Read / Watch / Listen
_(scored 5–7, max 15 — any format)_

- **[Article Title](url)** · Source · #Developer-Tools
  > One-sentence summary.

- 🎙 **[Episode Title](url)** · 1h 12min · The TWIML AI Podcast · #AI-Research
  > One-sentence description.

- 📖 **[Book Title](url)** · Author · O'Reilly · Published May 2026 · #AI-Research
  > One-sentence description.

## 🧪 Try Something New
> Experimenting with: **Robotics & Embodied AI** (day 2 of 5)

- **[Article Title](url)** · Source
  > One-sentence summary.

## 📡 Tech Pulse
_(only shown when there is meaningful signal)_

...

---
_Engagement note: Developer Tools weight nudged up to 0.95 based on last 7 days._
```

If the pipeline found nothing worth surfacing, the digest reads:

```markdown
# News Digest — YYYY-MM-DD

Nothing made the cut today. Check back tomorrow.
```

---

## Configuration

`config.yaml` controls:

- Interest profiles (names, keywords, base weights)
- Score threshold for inclusion (default: 5)
- Rolling window size in hours (default: 48)
- Max articles per digest (default: 20 — 5 Top Stories + 15 More to Read)
- Engagement weight adjustment step size (default: 0.05)
- Experiment trial window in days (default: 5)
- Experiment proposal frequency in days (default: 7)
- Experiment engagement threshold for promotion recommendation (default: 25%)
- Schedule (e.g. daily at 07:00)
- Source list (feeds, URLs, subreddits, API keys)

---

## Non-Goals (out of scope for v1)

- Topics beyond Tech & AI
- Native mobile app
- Email or Notion delivery
- Real-time / live feed
- Full article archiving or search
- Social sharing
- Fully automated topic promotion (user always approves the final step)

---

## Resolved Decisions

| Question | Decision |
|---|---|
| Budget | Hard cap of $10–20/month across all services |
| AI scoring prompt user-editable? | No — internal to the pipeline |
| Max articles per day | 10–20 (pipeline targets quality, not quantity) |
| Time window for news | Rolling 48-hour window (configurable) |
| Engagement UI | Web app with click tracking and inline 👍/👎 |
| Experiment proposals | Autonomous — scheduled job proposes and starts trials without asking |
| Twitter access method | User connects their own account; app scrapes from it |
| Twitter Pulse frequency | Only shown when there is meaningful signal |
| Additional media formats | YouTube (via OAuth), Spotify/podcast RSS, books (Open Library + Google Books) |
| Email newsletters | Gmail OAuth (read-only); newsletters identified by sender patterns and allowlist; individual stories extracted and scored |
| Format mixing in digest | All formats scored on same 1–10 scale and compete for the same slots |
| Book discovery window | 30 days rolling (books are less time-sensitive than news) |
| Podcast discovery window | 7 days rolling (less time-sensitive than news) |
