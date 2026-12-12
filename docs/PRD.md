# Fast Food League: App Build Spec

Dec 10, 2026 · Aarush Gupta

> Source of truth for what the app is and how it should behave. Converted from the original
> "Fast Food League App Build Spec" PDF. Edit this file (not a copy) when the plan changes, and
> commit the change so every worktree and agent picks it up.

## Overview

Fast Food League is a social iPhone and Android app where friends log their fast food runs with receipt photos and compete on a shared leaderboard. The tone is a joke between friends: it "exposes" who eats the most fast food.

**Audience:** high school and college students in friend groups. Minimum age 13.

**Waitlist:** live at fastfoodleague.live, collecting first name and email through Formspree. Waitlist signups become the first TestFlight and beta invites.

**MVP scope (build this):**

- Accounts, profiles and usernames
- Adding friends by username and invite link
- Logging a purchase by taking a receipt photo in the app
- One friends leaderboard, the Hall of Shame: ranked by points, and bigger orders earn more points
- The feed: shows where and when friends logged a purchase
- Badges and titles
- 1v1 rivalries
- A daily reminder notification at a set time
- Report, block and in-app account deletion

**Out of scope for the MVP (do not build):**

- Bank linking (Teller or Plaid)
- Real-world prizes or gift cards
- Email receipt forwarding
- Location-based reminders
- Power Hours (time-based point multipliers, planned for later)
- Seasons and leaderboard resets
- Receipt Court (friends disputing receipts)
- Clean Streak leaderboard
- Dark theme
- Houses or group-vs-group competition
- Year-end "Fast Food Wrapped"

## Tech stack and services

The app is React Native on Expo with Supabase as the whole backend, and everything must fit free tiers at launch.

| Layer | Choice | Notes |
| --- | --- | --- |
| App framework | React Native with Expo, TypeScript | Use an Expo development build (EAS Build), not Expo Go, because ML Kit needs native code |
| Navigation | Expo Router | Bottom tab layout plus a modal route for the camera |
| Camera | react-native-vision-camera | Live capture only. No photo library uploads |
| Receipt text | Google ML Kit Text Recognition (on-device) | Free, offline, works on iOS and Android |
| Image prep | expo-image-manipulator | Resize to about 1000 px wide, JPEG about 100 to 150 KB, strip EXIF and location before upload |
| Database | Supabase Postgres | Row-level security on every table |
| Auth | Supabase Auth | Email one-time code plus Sign in with Apple (required on iOS if any social login is offered) and Google |
| Server logic | Supabase Edge Functions (TypeScript) | All scoring, duplicate checks and validation run here, never in the app. A separate Node server is optional, not needed for the MVP |
| Files | Supabase Storage, private bucket | Receipt photos only, deleted after 24 hours |
| Live feed | Supabase Realtime | Feed and leaderboard updates |
| Scheduled jobs | Supabase cron (pg_cron) calling Edge Functions | Photo cleanup hourly, rivalry settlement daily |
| Push | Expo Notifications | Daily reminder is scheduled locally on the phone; friend and rivalry alerts come from the server |
| Crash reporting | Sentry free tier | |
| Testing | TestFlight and Google Play internal testing | |

**Free-tier guardrails** (Supabase free plan: 500 MB database, 1 GB storage, 5 GB egress per month):

- Compress every receipt photo before upload and delete it after 24 hours. Keep only the extracted text.
- Receipt photos are never shown in the feed, so they add almost nothing to bandwidth.
- Free projects pause after 7 days with no activity; restore from the dashboard during development.

## Design system

The app uses the Drive-Thru Daylight palette (the waitlist colors) as its only theme (no dark mode in the MVP), with Rubik for UI text and Courier Prime for receipts. Mockups of every MVP screen are in the Fast Food League App Design canvas.

### Color tokens

| Token | Color | Use |
| --- | --- | --- |
| bg | #FFF8E8 | Screen background |
| surface | #FFFFFF | Cards, tab bar, list groups |
| surfaceSoft | #FFF1CC | Secondary buttons, pinned rows |
| text | #1F1A17 | Primary text, icons |
| textMuted | #5A4E46 | Timestamps, captions, inactive tabs |
| primary | #E65747 | Log button, primary actions, your rivalry bar |
| onPrimary | #1F1A17 | Text on primary (never white: white fails contrast) |
| highlight | #F5C46B | Points chips, active tab pill |
| win | #90DCCA | Rivalry opponent bar, wins, accept |
| divider | #F3EAD3 | Row separators |
| camera | #15110E | Camera screen background only (dark so the receipt stands out) |

### Type

Rubik and Courier Prime from Google Fonts via `@expo-google-fonts`.

| Style | Font and size | Use |
| --- | --- | --- |
| Display | Rubik 30, ExtraBold | Screen titles |
| Title | Rubik 22, Bold | Card titles, sheet titles |
| Body | Rubik 15 to 16, Regular | Feed text, descriptions |
| Label | Rubik 12 to 13, SemiBold, uppercase with 0.04 to 0.06 em tracking | Section headers, chips |
| Number | Rubik 26 to 30, ExtraBold | Scores and stats |
| Receipt | Courier Prime 14 to 17, Bold | Anything printed on a receipt |

Support Dynamic Type: sizes scale with the system setting; layouts wrap instead of truncating.

### Shape and spacing

- Spacing scale: 4, 8, 12, 16, 20, 24. Screen side padding 20.
- Corner radius: 12 buttons, 16 to 20 cards, 24 hero cards, 999 chips and pills.
- No borders or drop shadows on cards; separation comes from the cream background against white surfaces. The only shadow is on floating elements (pinned leaderboard row, bottom sheets).
- Icons: Lucide (`lucide-react-native`), 2 px stroke, 24 px in the tab bar, 18 to 22 px elsewhere. No emoji in the UI.

### Tab bar

- Five items, always labeled: Feed, Board, Log, Rivals, You.
- Log is a raised 64 px circle in primary with a camera icon; it opens the camera as a full-screen modal.
- Active tab: highlight pill (56 × 32) behind the icon, bold label, `aria-current` / `accessibilityState.selected`. Inactive: textMuted.
- Each tab target at least 48 × 56 px. The bar is 64 px tall plus the bottom safe area, and stays visible on every screen except the camera.

## Screens and navigation

The app has four tab screens plus the Log camera modal; the design canvas has a mockup of each, matched to the rows below.

| Screen | Route | What it shows | Main actions |
| --- | --- | --- | --- |
| Feed (home) | `/(tabs)/feed` | Title, a dark rivalry strip (you vs rival, split progress bar, days left), then posts newest first: who logged where and when, with points; badge posts; rivalry results | Notifications bell; tap rivalry strip to open Rivals; long-press a post for Report and Block |
| Board | `/(tabs)/board` | Hall of Shame: podium for the top 3 with heights showing rank, ranks 4 and down in a list with title badges, and the user's own row pinned above the tab bar with "X pts behind [name]" | Tap a person to open their profile |
| Log | `/log` (full-screen modal) | Camera view on a dark background, receipt guide frame with corner marks, hint text, shutter. After capture: a cream bottom sheet with the parsed receipt in Courier Prime and the points it earns, Rescan and Log it | Close, flash, shutter, Rescan, Log it |
| Rivals | `/(tabs)/rivals` | Active rivalry card (avatars, VS, points in the 7 days, split bar, who leads and by how much, loser's title stakes), incoming challenges with Accept and Not now, past rivalries with Won and Lost tags | New rivalry (pick friend, pick stakes title from a list) |
| You | `/(tabs)/you` | Profile card (avatar, name, username, chosen title), stats (total points, visits, total spent), top chain, badge grid with progress on locked badges | Settings: reminder time, notifications, privacy policy, blocked users, delete account |

Other screens (not mocked yet, follow the same system): sign-up and age gate, username setup, add friends (search plus invite link share sheet), friend profile, new rivalry flow, settings.

Empty states: Feed with no friends shows an invite card; Board with fewer than 3 people hides the podium; Rivals with none shows a "Start your first rivalry" card.

## Features and game rules

Bigger orders earn more points: every visit gets 10 points plus 1 point per whole dollar, with the dollar part capped at $40. The leaderboard ranks friends by total points.

### Scoring

| Rule | Value |
| --- | --- |
| Points per logged visit | 10 + whole dollars of the order total |
| Dollar cap | Only the first $40 counts, so one visit earns at most 50 points |
| Daily cap | 3 counted visits per user per day; more visits are logged but score 0 |
| Receipt age limit | Purchase must be within the last 48 hours |

Examples: a $4.50 order earns 14 points, a $12.47 order earns 22, and a $65 order earns 50. The 10-point base keeps cheap runs worth logging, and the $40 cap stops one big (or fake) receipt from deciding the board. The cap and rate live in one server config file so they are easy to tune.

### Leaderboard: Hall of Shame (friends only)

- Ranked by total points, highest first. Ties go to whoever reached the score first.
- Totals never reset in the MVP (seasons are out of scope).
- The signed-in user's own row is always visible, pinned at the bottom when off screen, with how far behind the next person they are.

### The feed

- When a friend logs a purchase, a post shows who, where and when: "Jake logged Taco Bell", "Today · 2:13 AM", and the points earned.
- The receipt photo and the order total are not shown in the feed.
- Other post types: a friend earned a badge, a rivalry ended.
- Long-press any post for Report and Block.

### Badges and titles

A user picks one earned title to show on their profile.

| Badge | How it's earned |
| --- | --- |
| Drive-Thru Demon | Hold #1 on your friends' leaderboard (moves when someone passes you) |
| Big Spender | Log a single order of $30 or more |
| Baja Blast Addict | 5 or more Taco Bell visits in 7 days |
| Loyal Soldier | 10 visits, all at one chain |
| The Tourist | Visits at 10 different chains |

### Rivalries (1v1)

- A user challenges a friend to a 7-day rivalry. The friend must accept.
- Whoever earns more points during the 7 days wins.
- The winner picks a joke title the loser must display for 7 days, from a fixed list (for example "Nugget Goblin", "Sauce Packet", "Certified Snacker"). No free-text titles, to avoid abuse.
- One active rivalry per pair of friends at a time.

### Daily reminder

- One local notification per day at a time the user picks in settings (default 9:00 AM): "Any runs yesterday? Log the receipt before it gets lost." Users can turn it off.

## Receipt pipeline

The phone reads the receipt; the server decides whether it counts. The app never writes points directly.

1. **Capture.** The camera screen opens from the center tab button. It shows a receipt-shaped guide frame. Only live capture is allowed; there is no photo library picker.
2. **Read on the phone.** ML Kit returns text blocks. Parsing rules extract: chain, store number, date, time, total, order or transaction number, and whether delivery fees appear.
   - Chain detection matches known chain names and aliases (start with: McDonald's, Taco Bell, Chick-fil-A, Wendy's, Burger King, Sonic, Whataburger, Popeyes, KFC, Subway, Chipotle, Raising Cane's, Jack in the Box, Arby's, Panda Express, Five Guys, In-N-Out, Dairy Queen, Domino's, Pizza Hut).
   - Total = the line containing "TOTAL" that is not "SUBTOTAL", or the largest currency amount near the bottom.
   - Write per-chain parsing tweaks in one file so new chains are easy to add.
3. **Confirm.** A receipt-style sheet shows "Taco Bell · $12.47 · 2:13 AM · +22 pts". The user can only tap Log it or Rescan. Extracted values are not editable. If a required field is missing, show "Couldn't read the receipt" and offer Rescan.
4. **Upload.** Compress the photo (about 1000 px wide, strip EXIF), upload to the private receipts bucket at `receipts/{user_id}/{uuid}.jpg`, then call the `submit-receipt` Edge Function with the extracted fields and the storage path.
5. **Server checks** (in `submit-receipt`, in this order):
   - Required fields present; chain is on the supported list.
   - Purchase time within the last 48 hours.
   - Plausibility: total between $1 and $80; time not in the future.
   - Fingerprint: build `chain|store_number|date|time|total|order_number` (lowercase, normalized), hash with SHA-256, insert into `receipt_fingerprints`, which has a unique constraint. A conflict means the receipt was already claimed: reject with "This receipt was already logged."
   - Daily cap: if the user already has 3 scored visits today, store the visit with 0 points.
   - Compute points (10 + whole dollars, dollar part capped at $40), write the visits row and the feed post.
6. **Notify.** Push to friends who have feed alerts on, and to the rival if a rivalry is active.
7. **Expire.** An hourly scheduled job deletes photos older than 24 hours through the Supabase Storage API (not by deleting `storage.objects` rows) and clears `photo_path` on the visit.

What is kept forever: chain, store number, total, purchase time, points, fingerprint hash. Never the photo.

Known gap: a technical user could send fake fields straight to the Edge Function. Mitigations are the uploaded photo (kept 24 hours so reports can be reviewed), server checks, daily caps, rate limits (10 submissions per user per hour), and per-visit scoring. Server-side re-reading of flagged photos can come later.

## Data model

Eight table groups cover the MVP; every table has row-level security, and only Edge Functions (service role) write points, visits and badges.

| Table | Key columns | Who can read | Who can write |
| --- | --- | --- | --- |
| `profiles` | `id` (= auth user id), `username` (unique), `first_name`, `avatar_color`, `title_badge_id`, `birth_year`, `reminder_time`, `total_points`, `created_at` | Self and accepted friends | Self (except `title_badge_id` and `total_points`, set via function) |
| `friendships` | `id`, `requester_id`, `addressee_id`, `status` (pending, accepted, blocked), `created_at` | Both parties | Requester creates; addressee accepts; either removes |
| `visits` | `id`, `user_id`, `chain`, `store_number`, `total_cents`, `purchased_at`, `points`, `photo_path` (null after 24 h), `status` (counted, capped, removed) | Self and friends (`total_cents` self only) | Edge Function only |
| `receipt_fingerprints` | `hash` (primary key, unique), `visit_id`, `created_at` | Nobody (function only) | Edge Function only |
| `feed_posts` | `id`, `visit_id`, `user_id`, `kind` (logged, badge, rivalry_result), `created_at` | Friends of `user_id` | Edge Function only |
| `badges` / `user_badges` | `badges`: `id`, `name`, `description`; `user_badges`: `user_id`, `badge_id`, `earned_at`, `expires_at` | Friends | Edge Function only |
| `rivalries` | `id`, `challenger_id`, `opponent_id`, `status` (pending, active, done), `starts_at`, `ends_at`, `challenger_points`, `opponent_points`, `winner_id`, `loser_title` | Both parties and friends | Challenger creates; opponent accepts; function settles |
| `reports` | `id`, `reporter_id`, `target_user_id`, `visit_id`, `reason`, `created_at` | Nobody (admin only) | Any signed-in user |

**View:** `leaderboard_points`: total points for the viewer's accepted friends plus themselves, highest first.

**Edge Functions:** `submit-receipt`, `respond-friend-request`, `create-rivalry`, `settle-rivalries`, `cleanup-photos`, `validate-profile`, `delete-account`.

**Scheduled jobs:** `cleanup-photos` hourly; `settle-rivalries` daily at 12:05 AM US Central.

## Safety, privacy and store requirements

These are launch blockers: the App Store and Google Play reject social apps without them.

- **Age gate:** ask birth year at sign-up; block under 13. Store only the year.
- **Friends-only visibility:** visits, feed posts and profiles are visible only to accepted friends. No public profiles or global leaderboard in the MVP.
- **Report and block:** every feed post and profile has a menu with Report and Block. Blocking removes the friendship and hides both users from each other everywhere.
- **Account deletion in the app:** Settings → Delete account calls `delete-account`, which removes the auth user, profile, visits, photos and friendships.
- **Privacy policy and terms:** hosted on fastfoodleague.live, linked from sign-up, Settings and both store listings.
- **Photos:** strip EXIF and location before upload; private bucket; short-lived signed URLs (5 minutes); deleted after 24 hours.
- **No live location:** feed posts show the chain and time but never a store address, so a post can't be used to find someone in real time.
- **Username and name filtering:** reuse the waitlist filter (normalize look-alike characters, collapse repeats, block slurs and joke names, check email domains). Run it on the server in a `validate-profile` check, not just in the app.
- **Notifications:** ask permission after the first logged receipt, not on first launch.

## Build order and acceptance criteria

Build in this order; each step is done when its check passes on a real iPhone and a real Android phone.

1. **Project setup.** Expo + TypeScript + Expo Router, EAS development build, Supabase client, design tokens file, tab bar shell with placeholder screens.
   - Done when: the app installs from a dev build and all five tabs open.
2. **Auth and profiles.** Sign up with email code, Apple and Google; birth year gate; username with server-side filtering.
   - Done when: an under-13 birth year is blocked, a slur username is rejected by the server, and a valid user lands on the Feed.
3. **Friends.** Search by username, invite link, requests, accept, remove, block.
   - Done when: two test accounts can become friends and see each other; blocking hides both ways.
4. **Receipt capture.** Camera screen, ML Kit parsing, confirm sheet, compressed upload, `submit-receipt` with all server checks and points.
   - Done when: a real $12.47 receipt logs once for 22 points; the same receipt photographed again is rejected as already logged; a 3-day-old receipt is rejected; a $65 receipt scores 50.
5. **Feed and leaderboard.** Feed with Realtime, Hall of Shame leaderboard, pinned own row.
   - Done when: friend B sees "A logged Taco Bell" within 5 seconds of A logging, and the board ranks by total points.
6. **Badges and titles.** Award rules, title picker on the profile.
   - Done when: a $30+ receipt awards Big Spender, and passing the #1 friend moves Drive-Thru Demon (test with seeded data).
7. **Rivalries.** Challenge, accept, live head-to-head, settlement, loser title.
   - Done when: a 7-day rivalry settles automatically and applies the chosen title.
8. **Photo cleanup.** Hourly job deletes receipt photos older than 24 hours.
   - Done when: photos older than 24 hours are gone from storage and `photo_path` is cleared.
9. **Notifications.** Daily reminder at the user's chosen time, friend and rivalry pushes.
10. **Store readiness.** Report and block everywhere, account deletion, privacy policy links, app icon, splash screen, TestFlight build for the waitlist.

## Rules for Claude Code

- Use the design tokens from the Design system section; no hard-coded colors or font sizes in components.
- Never compute points, streaks or badges in the app. The app displays what the server returns.
- Every Supabase table gets row-level security before any screen reads from it.
- Keep secrets (Supabase service role key, Sentry DSN for the server) out of the app bundle; the app only uses the public anon key.
