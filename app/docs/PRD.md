# Fast Food League: App Build Spec

Dec 10, 2026 · Aarush Gupta

> Source of truth for what the app is and how it should behave. Converted from the original
> "Fast Food League App Build Spec" PDF. Edit this file (not a copy) when the plan changes, and
> commit the change so every worktree and agent picks it up.

## Overview

Fast Food League is a social iPhone and Android app where friends log their fast food runs with receipt photos and compete on a shared leaderboard, plus an Everyone leaderboard with every user on the app. The tone is a joke between friends: it "exposes" who eats the most fast food.

**Audience:** high school and college students in friend groups. Minimum age 13.

**Waitlist:** live at fastfoodleague.live, collecting first name and email through Formspree. Waitlist signups become the first TestFlight and beta invites.

**MVP scope (build this):**

- Accounts, profiles and usernames
- Adding friends by username and invite link (the link is just `fastfoodleague.live`, the same for everyone; the shared message adds your username)
- Logging a purchase by taking a receipt photo in the app
- Two leaderboards, both ranked by points: the friends Hall of Shame, and an Everyone board with every user on the app (public card only; see Leaderboards)
- The feed: shows where and when friends logged a purchase
- Badges and titles
- Streaks: days in a row with a counted visit, shown with a flame, and a fire ring on the avatar for long streaks
- A first-run invite screen, so new users bring friends before they see the feed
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
- School, city or regional leaderboards (may come later; Everyone plus Friends covers launch)
- Year-end "Fast Food Wrapped"

## Tech stack and services

The app is React Native on Expo with Supabase as the whole backend, and everything must fit free tiers at launch.

| Layer | Choice | Notes |
| --- | --- | --- |
| App framework | React Native with Expo, TypeScript | Use an Expo development build (EAS Build), not Expo Go, because ML Kit needs native code |
| Navigation | Expo Router | Bottom tab layout plus a modal route for the camera |
| Camera | expo-camera | Live capture only. No photo library uploads for receipts |
| Profile photos | expo-image-picker (library or camera, square crop), expo-image for cached display | The only place the photo library is used |
| Photo moderation | AWS Rekognition `DetectModerationLabels`, called from the `set-avatar` Edge Function | Every profile photo is checked before anyone sees it. Secrets: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` (IAM user limited to that one action) |
| Receipt text | Google ML Kit Text Recognition (on-device) | Free, offline, works on iOS and Android. Used for the instant preview only; the server reads the photo itself |
| Server receipt reading | Cloud OCR API called from `submit-receipt` (Google Cloud Vision is the default choice) | Source of truth for every receipt's fields. Paid past the free monthly quota; this is the one planned exception to the free-tier rule |
| Device attestation | Apple App Attest and Google Play Integrity | Proves `submit-receipt` calls come from the real app on a real device. Check the current Expo SDK docs for a supported module before picking a library |
| Image prep | expo-image-manipulator | Resize to about 1000 px wide, JPEG about 100 to 150 KB, strip EXIF and location before upload |
| Database | Supabase Postgres | Row-level security on every table |
| Auth | Supabase Auth | Email 6-digit one-time code plus Sign in with Apple (required on iOS if any social login is offered) and Google. Emails go through Resend SMTP from `Fast Food League <noreply@mail.fastfoodleague.live>` (a verified sending subdomain), with a code-only template. Supabase caps auth email at 30 an hour; Resend's free plan allows 100 a day |
| Server logic | Supabase Edge Functions (TypeScript) | All scoring, duplicate checks and validation run here, never in the app. A separate Node server is optional, not needed for the MVP |
| Files | Supabase Storage, private buckets | Receipt photos, deleted after 24 hours. Profile photos: `avatar-uploads` (drop folder, own folder only) and `avatars` (approved, readable by the owner and friends) |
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

The app uses the Ketchup / Mustard / Lettuce palette (Color Hunt `#D90000` / `#FFEA93` / `#8DB355` / `#000000`) as its only theme (no dark mode in the MVP). Screens sit on mustard; content sits on cream "paper" cards outlined in black ink, like a sticker. JetBrains Mono is the UI font and Courier Prime is for receipts. `src/theme/tokens.ts` holds the live values; components never hard-code colors.

### Color tokens

| Token | Color | Use |
| --- | --- | --- |
| bg | #FFEA93 | Mustard screen background, including sign-up |
| surface | #FFF8E1 | Cream cards, rows, inputs, tab bar |
| surfaceSoft | #FFE066 | Selected options, the user's own leaderboard row, active tab pill |
| text | #000000 | Text, icons and every outline |
| textMuted | #5C5C5C | Timestamps, captions, inactive tabs |
| primary | #D90000 | Log button, primary buttons, your rivalry bar, rank 1 |
| onPrimary | #FFFFFF | Text on primary |
| highlight | #FFEA93 | Points chips, light text on dark cards |
| win | #8DB355 | Wins, Accept, visit stat icons |
| divider | #EAD9A0 | Row separators |
| camera | #0D0D0D | Camera screen background only |
| fireCream, fireMustard, fireOrange, fireRed | #FFF8E8, #F5C46B, #FF8A3D, #E65747 | Power Day fire animation; fireMustard also draws the stakes screen's crack, VS and card ring |
| vsLeft, vsRight | #E65747, #1F1A17 | The two halves of the stakes screen's versus split (you, then the rival) |

### Type

JetBrains Mono and Courier Prime from Google Fonts via `@expo-google-fonts`. Bold is only for headings; elsewhere emphasis comes from Medium weight and color.

| Style | Font and size | Use |
| --- | --- | --- |
| Display | JetBrains Mono Bold 28 | Screen titles |
| Title | JetBrains Mono Bold 20 to 22 | Card titles, feed headlines, sheet titles |
| Body | JetBrains Mono Regular 14 to 15 | Feed text, descriptions |
| Label | JetBrains Mono Medium 13 to 14 | Section headers, chips, tab labels (12) |
| Number | JetBrains Mono Medium 28 to 40 | Scores and stats |
| Receipt | Courier Prime 14 to 16 | Anything printed on a receipt |

Support Dynamic Type: sizes scale with the system setting; layouts wrap instead of truncating.

### Shape and spacing

- Spacing scale: 4, 8, 12, 16, 20, 24. Screen side padding 20.
- Corner radius: 12 buttons, 16 to 20 cards, 24 hero cards, 32 feed cards, 999 chips and pills.
- Every cream container (cards, rows, inputs, chips, tab bar) has a 2 px black outline. Shadows only on floating elements: the tab bar and bottom sheets.
- Icons: Lucide (`lucide-react-native`), 2 px stroke, 24 px in the tab bar, 18 to 22 px elsewhere. No emoji in the UI.

### Motion

- Built-in React Native `Animated` and `LayoutAnimation` for everyday UI motion. Reanimated for the Power Day fire, the stakes screen's versus entrance, and the new-rivalry step transitions, so those run on the UI thread.
- Every animation respects Reduce Motion: it either jumps to the end state or doesn't run.
- Examples: the sign-in / sign-up switch slides its red pill; the tab bar's highlight pill slides between tabs; the leaderboard fades quickly between boards and periods (each board and period is built once and kept, so switching never rebuilds the rows); new-rivalry steps slide like a stack push (forward from the right, back from the left, 300 ms) and cross-fade into the stakes step.

### Tab bar

- A floating cream capsule with a 2 px outline and a soft shadow, inset 16 from the screen edges and sitting just above the bottom safe area. Screens scroll underneath it.
- Five equal slots, always labeled: Feed, Board, Log, Rivals, You.
- Log is a 52 px red circle with a camera icon in the middle slot; it opens the camera as a full-screen modal.
- Active tab: a surfaceSoft pill behind the icon and label that slides to the selected tab; `accessibilityState.selected`. Inactive: textMuted.
- Visible on every tab screen; hidden on the camera and pushed screens.

## Screens and navigation

The app has four tab screens plus the Log camera modal.

| Screen | Route | What it shows | Main actions |
| --- | --- | --- | --- |
| Feed (home) | `/(tabs)/feed` | The Block is a fictional illustrated neighborhood. Its title has a dashed road underline and a smiling fries carton on wheels. The road draws in, the fries bounce into place and three rays pop using the Rivals intro timing (0.6 s, once per launch, static on return or with Reduce Motion). Each newly discovered chain gets a permanent lot; different spellings of one chain share it. Shops cluster along branching streets, with scenery filling the view at every zoom level. Recent visitors float above shops and a car passes through town. Reduce Motion keeps the scene still. The selected shop shows visits with names, dates, times and points. All activity lists visits, badges and rivalry results newest first. The active rivalry strip follows the posts. | Swipe to coast, touch to stop, pinch or use +/− to zoom, and recenter on the selected shop. Tap a shop or use the arrows to browse restaurants. Switch day/night, open All activity, check notifications or tap the rivalry strip to open Rivals. Tap a post for the friend’s profile or long-press for Report and Block. |
| Board | `/(tabs)/board` | The title is "Hall of" followed by a red rubber stamp reading SHAME, tilted slightly counterclockwise, and a disappointed fries character. The first time the board opens after each app launch, the stamp slams down from enlarged and invisible with a small bounce, and the fries hop once on impact (0.64 s total, no loop; later visits and Reduce Motion show it still). Below it, a Friends / Everyone switch, then "This week" and "All time" chips. The top three stand on a **podium** (left to right #2, #1, #3): avatar, name, then a block with the big rank number and points. #1 has the tallest red block, a crown over the avatar and the streak line ("14 day streak"); #2 is mustard, #3 cream. Everyone from #4 sits in one outlined card under the podium, one compact row each: rank, avatar, name ("Jake" on Friends, "@jakeyb" on Everyone) with the streak flame, rank movement since yesterday (green "▲2", red "▼1", or "–"), and points. The user's own row is highlighted; when it's off screen a floating card pins above the tab bar: "#2,006 · You", "Log 1 receipt to climb" (the fewest $30 visits that would pass the next player), points, and a red progress bar toward the player one rank up. On Friends a "Find your friends" search pill follows the list. The board opens on Friends when the user has friends, otherwise on Everyone. | Switch board and period; Friends: tap a person to open their profile; Everyone: tap for the public card, long-press for Report and Block |
| Log | `/log` (full-screen modal) | Camera view on a dark background, receipt guide frame with corner marks, hint text, shutter. After capture: a cream bottom sheet with the parsed receipt in Courier Prime and the points it earns, Rescan and Log it | Close, flash, shutter, Rescan, Log it |
| Rivals | `/(tabs)/rivals` | Title: "Rivals" with a red underline and two fries crossed like swords under red clash marks. On the first visit after each app launch the underline draws on, the fries swing from upright into an X and the clash marks burst out (about 0.6 s, no loop; later visits and Reduce Motion show it still). Active rivalry card (avatars, VS, points so far, split bar, who leads and by how much, a line like "One $16 order flips it", the Power Day stakes), incoming challenges with Accept and Not now, your outgoing challenge with Cancel, past rivalries with Won and Lost tags | New rivalry (pick a rival from Friends or Everyone, pick length, see the stakes) |
| You | `/(tabs)/you` | The You title has a red underline and a tilted snapshot of the winking fries mascot. The line draws in, the photo pops into place and the flash appears once per launch (0.6 s, static on return or with Reduce Motion). Profile card (avatar, name, username, chosen title), stats (total points, friends rank, Everyone rank, visits, total spent, top chain), badge grid with progress on locked badges | Settings: profile photo, reminder time, notifications, show me on the Everyone leaderboard, privacy policy, blocked users, delete account |

Other screens:

- **Sign-up / sign-in** (`/(auth)/welcome`): mustard background, a two-option switch (Sign in / Sign up) whose red pill slides between them, the logo, name and email fields, then Google and Apple buttons. Email sign-up goes through the email code, the birth-year gate, then username. Google and Apple ask only what those apps always ask (Google's account picker, Apple's Apple ID sheet): no email code and no birth year; a new account then picks a username (first name comes from the account), and an existing account goes straight in. Email codes are only for new accounts and for returning after a while: Sign out parks the session on the phone for 2 days instead of revoking it, and signing in again with the same email within that time goes straight in with no code. A different email, sign-up, or a park older than 2 days revokes it and sends a code. Sign-up checks first whether a finished account already has that email and, if so, says "An account already exists. Try signing in instead." without sending a code. Asking for another code within a minute says how many seconds to wait, not that the email limit was hit.
- **First-run invite**: the first screen of a brand-new account, shown in place of the tabs (no route of its own, so sign-up lands on it in one transition). Title "Bring your crew", a line explaining that the Hall of Shame is just you and your friends and that until they join you're ranked against everyone on the app, then the same invite link (Share, Copy) and username search as Add friends. No back button. The footer says "Skip for now" until the user shares or copies their link or sends a request, then "Done". Either goes to the Feed. Returning sign-ins skip it.
- **Friend profile** (`/friend/[id]`): avatar, title, name; a stat strip (points, rank, record against you, run count and top chain); two tiles for total spent and spent per run; the live head-to-head if you're rivals. Challenge button, and a menu for Report and Block.
- **New rivalry** (`/rivalry/new`, modal), three steps:
  1. "Who's your rival?": pick a friend (skipped when started from their profile).
  2. "How long?": 3 days, 1 week (default) or 2 weeks.
  3. "The stakes", a full-screen 1v1 versus screen (`Versus`). The top ~60% splits along a jagged 7-segment crack: you on the left (vsLeft) with avatar, name, title, points and rivalry record; the rival lower on the right (vsRight) in cream text; a tilted "VS" on the crack. A black stakes card with a mustard ring overlaps the split: "WINNER TAKES", ⚡ "1.5x POWER DAY", "Winner earns 1.5x points for a day. Loser gets 0.9x." Below it "[length] · Most points wins" and "CHALLENGE [NAME]". Names and numbers come from the rivalry data.
  - Entrance (~2.1 s, once per visit, one clock on the UI thread): the halves slide in from the sides, the crack draws segment by segment, your profile drops in and the rival's rises with a small bounce, VS slams in, the screen shakes once with a Medium haptic, then the card, the terms line and the button rise in. The fire loops start at 1.9 s. A tap anywhere skips to the end; the button can't be pressed until then.
  - Steps move with a slide (forward from the right, back from the left); the stakes step cross-fades in because its entrance is the motion.
- **Power Day fire animation** (`PowerDayText`): a fire gradient sweeps through the letters, embers rise behind them, and the ⚡ pulses. On its own it opens with a reveal (springs in, shakes, bursts embers). On the stakes screen the reveal is off: the sweep runs through "1.5x POWER DAY" every 2 s and the ⚡ pulses to 1.18x every 1.6 s, starting when the entrance reaches 1.9 s. Loops pause off screen. With Reduce Motion on, the stakes screen shows its final state at once and nothing moves.
- **Add friends**: search plus an invite-link share sheet.
- **Notifications** and **Settings**: follow the same system.

Empty states: Feed with no friends shows "Nobody's eaten. Suspicious." with Invite friends, plus "See who's on the app", which opens the Board (strangers never appear in the feed; they're on the Everyone board). The Friends board with only the user says "A league of one. Invite people." with Invite people, or, once the user has shared their link or sent a request, "Invites sent. Now we wait." with Invite more people; both add "See where you rank on Everyone". Rivals with none shows a "Start your first rivalry" card.

## Features and game rules

Points are money spent, up to $30 a visit: $1 = 1 point. The goal is more visits, not bigger orders, so one huge order can't buy the top spot. The cap sits above what most high schoolers spend in one run (usually under $20). The only other difference between points and dollars is a multiplier window (a Power Day now; Power Hours later). Both leaderboards rank by points.

### Scoring

| Rule | Value |
| --- | --- |
| Points per counted visit | Order total in dollars, capped at $30, times the active multiplier, rounded to the nearest whole point |
| Multiplier | 1x normally; 1.5x on a Power Day, 0.9x the day after losing a rivalry (see Rivalries). Power Hours come later. |
| Per-visit cap | Only the first $30 of an order counts. Bigger orders are accepted and logged, and the confirm sheet tells the user only $30 counts (for example "$42.18 order · only $30 counts · +30 pts"). |
| Base points, daily visit cap | None. |
| Receipt age limit | Purchase must be within the last 48 hours |

Examples: a $4.50 order earns 5 points, a $12.47 order earns 12, and a $65 order earns 30. On a Power Day the $12.47 order earns 19 and the $65 order earns 45. A friend's total spent (shown on their profile) is the real money spent, so it can be higher than their points when orders went over the cap. A fake receipt must never score at all (see Fake receipt defense). The multiplier values live in one server config file so they are easy to tune.

### Leaderboards

Two boards. Friends is where people know each other; Everyone is there so nobody starts alone. A new user with no friends competes on Everyone right away, and invites friends to build their own Hall of Shame.

**Shared rules (both boards):**

- Ranked by points for the chosen period, highest first: "This week" (since Monday 12:00 AM US Central) or "All time". Ties go to whoever reached the score first.
- Totals never reset in the MVP (seasons are out of scope).
- Only counted visits score. Held and removed visits never count, and an account with scoring turned off (3 strikes) is left off both boards.
- The signed-in user's own row is always visible, pinned at the bottom when off screen, with how far behind the next person they are.
- Each row shows rank movement since yesterday: the rank each player held at 12:00 AM US Central today minus their rank now (computed from counted visits, so no snapshot job is needed). Players who joined today show no movement.

**Friends (Hall of Shame):** the user and their accepted friends: name, points, streak and rank movement, and a tap opens the full profile (where visits and the rest live).

**Everyone:** every user on the app who hasn't opted out. It's one board with all users, not split by place.

- Shows the top 100, plus the user's own rank and row wherever they are (for example "#1,284").
- Each row is a **public card** and nothing more: avatar color and initial, username, chosen title, rank, rank movement, points and streak. Never first name, birth year, visits, chains, times, totals spent, or any feed activity. Tapping a row opens the same public card larger; there is no full profile for non-friends.
- Long-press a row for Report and Block. Blocked users are hidden from each other on Everyone too.
- A Settings switch, "Show me on the Everyone leaderboard", is on by default. Turning it off removes the user from the Everyone board for all other users (they still see their own rank). Their friends board is unaffected.
- Anyone on Everyone can be challenged to a rivalry (see Rivalries). There is no messaging. Friend requests still go through username search and invite links.
- Usernames are public here, so the server-side username filter (`validate-profile`) is a launch blocker for Everyone.

### Streaks

- A streak is the number of days in a row (US Central calendar days) with at least one counted visit, ending today or yesterday. It breaks after a full day with no counted visit. Held visits don't count until a review releases them; removed visits never do.
- The server computes it (in `submit-receipt`, `review-visit` and the daily job) and stores it on the profile. The app only displays it.
- From 2 days: a Lucide flame and the day count next to the person's name on both boards, and "N-day streak" under the name on profiles and the Everyone public card.
- From 7 days: a fire ring around the avatar (fire gradient). On profiles and the public card it slowly spins with a soft pulsing glow; in lists it stays still so long boards stay smooth. Loops pause off screen; Reduce Motion shows the still ring.
- Streaks don't change points. Thresholds live in one config value each so they're easy to tune.

### Badges

Six badges, awarded only by the server from counted visits (held and removed visits never count). Earning one posts "earned <badge>" to friends' feeds and notifies the owner. Any earned badge can be picked as the title shown under the name. Locked badges show progress on the You tab. Tapping a badge on the You tab or a friend's profile opens a small sheet with its status (earned date, or progress), how to earn it and whether it's kept.

| Badge | How to earn it | Keeps it? |
| --- | --- | --- |
| Big Spender | One order of $30 or more (the real total, not the capped points) | Permanent |
| Baja Blast Addict | 5 Taco Bell runs within any 7 days | Permanent |
| Loyal Soldier | 10 runs at one chain | Permanent |
| The Tourist | Runs at 10 different chains | Permanent |
| Drive-Thru Demon | #1 on your own friends board this week (points since Monday 12:00 AM US Central, ties to whoever got there first), with at least one friend on it and more than 0 points | Moves: when someone passes you, or the week rolls over and you aren't #1 again, yours expires and that title clears; taking #1 back earns it again with a new post |
| Heavyweight Champ | #1 on the Everyone board, all time, with more than 0 points. Players hidden from Everyone or with scoring off don't count | One holder in the whole app. When someone passes you it moves to them |

- Anyone can see another player's earned badges: on a friend's profile, and on the public card of anyone on the Everyone board (`public.player_badges`). Players hidden from Everyone show badges only to friends; blocked players see none.
- Chains are matched by identity (`src/lib/chains.ts` and the matching SQL), so "McDonalds" and "McDonald's" are one chain for Loyal Soldier and The Tourist.
- Each player is judged on their own friends board, so two people in different friend groups can both hold Drive-Thru Demon.
- An hourly job (`refresh-weekly-badges`) clears Drive-Thru Demon at the Monday rollover, since the weekly board resets without any visit.
- Checks run when a visit is counted, held, released or removed, when friends are added, removed or blocked, and when scoring is turned off or on (`supabase/migrations/20261220020000_badge_awards.sql`, `20261220030000_weekly_demon_champ.sql`). Permanent badges stay even if the visit that earned them is later removed.

### Profile photos

- Settings → Profile photo: choose from the library or take one (square crop), or remove it. The app resizes to 512 px JPEG, which also drops EXIF and location.
- The photo goes to the private `avatar-uploads/{user_id}/` folder, then `set-avatar` checks it with AWS Rekognition. Any moderation label at 50% confidence or more rejects it: explicit or suggestive content, swimwear or underwear, violence, gore, drugs, tobacco, alcohol, gambling, rude gestures and hate symbols. Rejected uploads are deleted and the user sees "That photo can't be used. Pick a different one." Approved photos are copied to `avatars/{user_id}/{uuid}.jpg` and set as `profiles.avatar_path`.
- Fails closed: if moderation isn't configured or errors, nothing is published. Ten tries a day per user; every check is logged in `avatar_checks` (labels kept, never the photo).
- **Friends only.** The owner and accepted friends see the photo (`friend_avatars()` plus storage policies on `can_see`, excluding blocked pairs). Strangers on Everyone, stranger rivals, search results and requests keep the color-and-initial avatar, matching the public-card rule.
- Deleting the account removes both folders.

### The feed

- The Block grows in discovery order. Each new shop takes a randomized lot beside an existing one. The first discovery seeds the layout so shops stay put across visits. Repeat visits use the same lot. The device remembers only the ordered restaurant names for that account, with no coordinates or visitor details.
- Visits, visitor avatars, badges and rivalry results disappear from the feed seven days after posting. Restaurants remain on the map even when all their visits have expired. A new visit shows only current activity. Expiry does not change points, badges, records or standings.
- Every logged receipt also adds a notification for its owner ("You logged Taco Bell · $12.47 · +12 pts"), created already read so it doesn't light the bell. Tapping it opens The Block.
- In-app notifications disappear seven days after creation, including unread ones. Expired items no longer count toward the bell indicator. These are rolling seven-day windows, independent of the weekly leaderboard reset.

- When a friend logs a purchase, a post shows who, where and when: "Jake logged Taco Bell", "Today · 2:13 AM", and the points earned.
- The receipt photo and the order total are not shown in the feed.
- Other post types: a friend earned a badge, a rivalry ended.
- Long-press any post for Report and Block.

### Rivalries (1v1)

- A user challenges a friend or any player on Everyone and picks the length: 3 days, 1 week or 2 weeks. The other player must accept, and the clock starts on accept.
- **One rivalry at a time.** So a Power Day never lands inside a rivalry where the other player has none:
  - A player can be in one active rivalry, and can have one challenge out at a time. They can receive several challenges.
  - They can't send or accept a challenge until the multiplier day from their last rivalry is over: the US Central day after it ended, whether they won (Power Day) or lost (0.9x day). A tie has no multiplier day, so there's no wait.
  - Players who are in a rivalry or waiting out a multiplier day can't be challenged.
  - Accepting a challenge cancels every other pending challenge either player is part of, sent or received. The challenger can cancel a pending challenge from Rivals.
  - When the user is locked, Rivals hides New rivalry and greys out Accept, and a friend's profile shows the reason instead of Challenge: "One rivalry at a time. Finish the one with Maya first.", "Your challenge to Maya is still waiting. Cancel it to challenge someone else." (blocks sending only), or "Your Power Day is tomorrow / ends at midnight. New rivalries open after it." `create_rivalry` and `respond_rivalry` enforce all of this; `my_rivalry_lock()` tells the app why the user is locked.
- **Picking a rival:** the first step has a Friends / Everyone switch (Friends first when the user has friends). Everyone has username search, a "Close to your level" list (the players nearest the user's points), and a "Random rival" button that picks one of the 20 nearest. Friends, the user, blocked players, and anyone in a rivalry or waiting out a multiplier day are left out; players who already challenged the user show "Challenged you already" (answer theirs on Rivals).
- **Rivals who aren't friends** see only each other's public card (see Leaderboards): username, avatar color and initial, title, points, streak, plus their rivalry record on the stakes screen. They are shown as "@username" everywhere (challenge cards, the rivalry card, the feed strip, notifications) and never by first name. Tapping them opens nothing; there is no full profile.
  - Only players shown on Everyone can challenge or be challenged by non-friends. Turning off "Show me on the Everyone leaderboard" turns this off both ways; friends can still challenge each other.
  - One challenge out at a time (above) also keeps anyone from spamming strangers. `create_rivalry` enforces it with the visibility rule and blocks.
  - Rivalry results between non-friends don't post to the feed. Everything else (scoring, Power Day, one rivalry at a time) works the same.
- Whoever earns more points during the rivalry wins. A tie has no winner.
- **Forfeit:** either player can give up an active rivalry from its card on Rivals, after a confirmation sheet. It ends right away with the scores so far and the other player wins. It counts as a normal loss: the winner gets the Power Day, the forfeiter the 0.9x day, and both wait it out. Past rivalries tag it "Forfeit" for the player who gave up. `forfeit_rivalry` does this on the server.
- **Testing:** dev builds show "Skip wait (dev)" while the user is waiting out a multiplier day. It calls `dev_skip_rivalry_wait`, which works only for accounts an admin listed in `private.test_accounts`, and drops only that user's wait (the multiplier still applies).
- **Stakes: the Power Day.** The day after a rivalry ends (US Central calendar day):
  - The winner's counted visits earn **1.5x** points.
  - The loser's counted visits earn **0.9x** points.
  - A tie gives no boost or cut to either.
  - Example: a $30 Taco Bell order normally earns 30 points. On a Power Day it earns 45; on the loser's day it earns 27.
- The multiplier is applied after the $30 cap and rounded to the nearest whole point.
- Held visits get the multiplier of the day they were captured if a review releases them.
- Power Day points count everywhere points count: the leaderboard and badges. They never count toward a rivalry, because no rivalry can be running on a multiplier day.
- No joke titles or other stakes for now.

### Daily reminder

- One local notification per day at a time the user picks in settings (default 9:00 AM): "Any runs yesterday? Log the receipt before it gets lost." Users can turn it off.
- The permission prompt appears after a logged receipt (the first one in practice, since the phone only asks once) or when the user turns the reminder on in Settings, never on first launch. If notifications are blocked, Settings shows an "Allow notifications" row that opens the phone's settings.

## Receipt pipeline

The phone reads the receipt; the server decides whether it counts. The app never writes points directly.

1. **Capture.** The camera screen opens from the center tab button. It shows a receipt-shaped guide frame. Only live capture is allowed; there is no photo library picker. When the camera opens, the app asks the server for a one-time capture token (see Fake receipt defense).
2. **Read on the phone.** ML Kit returns text blocks. Parsing rules extract: chain, store number, date, time, total, order or transaction number, and whether delivery fees appear.
   - Chain detection matches known chain names and aliases (start with: McDonald's, Taco Bell, Chick-fil-A, Wendy's, Burger King, Sonic, Whataburger, Popeyes, KFC, Subway, Chipotle, Raising Cane's, Jack in the Box, Arby's, Panda Express, Five Guys, In-N-Out, Dairy Queen, Domino's, Pizza Hut).
   - Every chain name follows `src/lib/chains.ts` before it is stored or shown. Spellings of one restaurant ("McDonalds", "MCDONALD'S #1234", "McD") get one identity and the official display name; unknown chains merge on spelling (case, accents, punctuation, trailing store numbers). The Block keys shops by this identity, so one restaurant never gets two buildings. A database trigger canonicalizes future `visits.chain` writes. Its SQL aliases are generated from the TypeScript source with `node scripts/chain-sql.mjs`; when the rules change, generate a **new** migration and keep the PG/TypeScript parity tests passing. Existing history is preserved, and feed assembly also normalizes older spellings.
   - Total = the line containing "TOTAL" that is not "SUBTOTAL", or the largest currency amount near the bottom.
   - Write per-chain parsing tweaks in one file so new chains are easy to add.
3. **Confirm.** A receipt-style sheet shows "Taco Bell · $12.47 · 2:13 AM · +12 pts". This is a preview; the server's result is final. The user can only tap Log it or Rescan. Extracted values are not editable. If a required field is missing, show "Couldn't read the receipt" and offer Rescan.
4. **Upload.** Compress the photo (about 1000 px wide, strip EXIF), upload to the private receipts bucket at `receipts/{user_id}/{uuid}.jpg`, then call the `submit-receipt` Edge Function with the extracted fields, the storage path, the capture token and a device attestation.
5. **Server checks** (in `submit-receipt`). The receipt scores only if it passes every check in [Fake receipt defense](#fake-receipt-defense), plus these rules:
   - Required fields present; chain is on the supported list.
   - Purchase time within the last 48 hours and not in the future.
   - Total at least $1. There is no upper limit; anything over $30 just counts as $30.
   - Compute points from the server-read total: dollars capped at $30, times the active multiplier, rounded to a whole point. Store the full total on the visit either way. If a rivalry involving the user ended the day before, apply the Power Day multiplier (1.5x for the winner, 0.9x for the loser; see Rivalries). Then write the visits row and the feed post. Held visits score 0 and get no feed post unless a review releases them.
6. **Notify.** Push to friends who have feed alerts on, and to the rival if a rivalry is active.
7. **Expire.** Photos are deleted through the Supabase Storage API (not by deleting `storage.objects` rows) and `photo_path` is cleared on the visit, after 24 hours, or after 7 days for held visits so they can be reviewed. For now `submit-receipt` does this for a batch on every call (no pg_net for a scheduled HTTP job); see Remaining work.

What is kept forever: chain, store number, total, purchase time, points, fingerprint hash, photo perceptual hash, and which checks failed. Never the photo.

### Fake receipt defense

**Rule: a receipt earns points only if it passes every check below.** There is no risk score, no weighting and no "count it but keep an eye on it" tier. Order size, point caps and the user's standing never relax a check. Each check either passes or ends in one of two outcomes:

- **Reject:** clear proof of cheating or a broken request. Nothing is stored except the failure, and the user sees an error.
- **Hold:** suspicious but not proven, often because a camera photo or OCR can be wrong. The visit is saved with 0 points, no feed post and no badge or rivalry credit. It earns points only if a review confirms it is real.

**Threat:** fake or edited receipts (AI image generators, Photoshop, HTML receipt templates, or a real receipt with a changed total) photographed on a screen or printout; reusing one real receipt more than once or across friends; and calling `submit-receipt` directly with made-up data instead of using the app.

**Why not only AI-image detection:** receipts are flat, plain images that generators fake well, detectors miss new models and photos of screens, and a live camera photo of a fake carries no generator watermark or metadata. Detection is one layer below, not the whole defense.

**Checks** (all MVP, all in `submit-receipt` unless noted):

| # | Check | How | If it fails |
| --- | --- | --- | --- |
| 1 | Rate limit | At most 10 submissions per user per hour | Reject |
| 2 | Real app, real device | A valid Apple App Attest or Google Play Integrity attestation on every call. Stops scripts, emulators and modified apps | Reject |
| 3 | Live capture token | When the camera opens, the app gets a token from the server, tied to the user, single use, valid for 5 minutes. The submission must carry it. Stops replaying old photos and scripted uploads | Reject |
| 4 | Photo exists | The storage object exists, belongs to this user, was uploaded within the token's window, and is a JPEG of a sensible size (20 to 400 KB) | Reject |
| 5 | Server reads the photo | The server runs cloud OCR on the uploaded photo and parses it with the same chain parsers the app uses (shared TypeScript module). **These server-read fields are the only ones used for checks and points.** If they disagree with what the app sent, the request was tampered with | Reject |
| 6 | Exact reuse | Fingerprint `chain\|store_number\|date\|time\|total\|order_number` (lowercase, normalized), SHA-256, inserted into `receipt_fingerprints` (unique). A conflict means the receipt was already claimed: "This receipt was already logged." | Reject |
| 7 | Edited reuse | 64-bit perceptual hash (pHash) of the photo, computed on the server. A Hamming distance of 6 or less to any photo from the last 30 days (any user) means the same receipt photographed again, possibly with a changed total | Hold |
| 8 | Shared receipt | Same chain, store number and purchase time (within 1 minute) as another user's visit | Hold |
| 9 | Screen or print recapture | A classifier for photos of screens (moiré, pixel grid, glare, bezels) and of printouts (paper texture, ink instead of thermal print). Pick the model or service during the build | Hold |
| 10 | AI-generated or edited image | An AI-image detector on every photo, plus a Content Credentials (C2PA) check. A C2PA record saying the image was generated or edited | Reject (C2PA) / Hold (detector) |
| 11 | Line-item math | Items + tax must equal the total within $0.05, and tax must be 0 to 12% of the subtotal. A receipt with no readable item lines fails | Hold |
| 12 | Receipt format | Store number, order number and the receipt's fixed text (header, footer, keywords) match that chain's known pattern, kept in the per-chain parser file | Hold |
| 13 | Reported visit | A friend reports a visit from the Report menu | That visit goes to Hold and its points are taken back until reviewed |

Failure codes are saved in `visits.check_failures` so reviews and later tuning can see what tripped.

**Review (MVP):** the developer reviews held visits in the Supabase dashboard (filter `visits` by `status = held`, look at the photo, kept 7 days). Releasing a visit awards its points through an Edge Function. Removing one sets it to `removed`. If no one reviews a held visit before its photo expires, it stays at 0 points. There is no in-app moderation UI in the MVP.

**Penalties:** each removed visit is a strike. 2 strikes in 30 days: every new submission from that user is held for review. 3 strikes: scoring is turned off for the account and it leaves the leaderboard. Reject outcomes from checks 2, 3 and 5 (tampering) count as a strike right away.

**Don't teach cheaters:** never tell the user which check failed. Rejections say "Couldn't verify this receipt", held visits say "Under review. Points are added if it checks out." The only specific message is "This receipt was already logged."

**Later** (not MVP): an in-app review queue, or Receipt Court, where friends review held receipts.

## Data model

These table groups cover the MVP; every table has row-level security, and only the server writes points, visits and badges.

| Table | Key columns | Who can read | Who can write |
| --- | --- | --- | --- |
| `profiles` | `id` (= auth user id), `username` (unique), `first_name`, `avatar_tone` (a theme avatar tone), `avatar_path` (approved photo, set only by `set-avatar`), `title_badge_id`, `total_points`, `streak_days`, `last_visit_day`, `created_at` | Self and accepted friends (everyone else only through the public-card functions) | Created by `validate-profile`; self may change only `avatar_tone`; title via `set_title`; points and streak by the server |
| `profile_private` | `id`, `birth_year` (null for Apple and Google), `reminder_time` (null = off), `show_on_everyone` (default true), `scoring_enabled` (false after 3 strikes) | Self only | Self may change `reminder_time` and `show_on_everyone`; the rest by the server |
| `friendships` | `id`, `requester_id`, `addressee_id`, `status` (pending, accepted, blocked), `created_at`. One row per pair; for a block, the requester is the blocker | Both parties (a block row only by the blocker) | Only through `send_friend_request`, `respond_friend_request`, `remove_friend`, `block_user`, `unblock_user` |
| `visits` | `id`, `user_id`, `chain`, `purchased_at`, `points`, `status` (counted, held, removed), `created_at` (capture time; decides the board period). The receipt migration adds `photo_path`, `photo_phash` and `check_failures` in server-only columns or tables | Self; friends see counted visits only | Edge Function only |
| `visit_details` | `visit_id`, `user_id`, `store_number`, `total_cents`, `order_number` | Self only (friends get total spent only as a sum through `profile_stats`) | Edge Function only |
| `receipt_fingerprints` | `hash` (primary key, unique), `visit_id`, `created_at` | Nobody (function only) | Edge Function only |
| `feed_posts` | `id`, `visit_id`, `user_id`, `kind` (logged, badge, rivalry_result), `created_at` | Self and accepted friends, excluding blocks with the author or either rivalry participant; the app reads assembled posts from the last 7 days through `block_feed` | Server only |
| `discovered_shops` | `user_id`, `chain_key`, `chain` (canonical name), `discovery_order` | Self only | `block_feed` appends the first time a chain appears for that account; never removed except on account deletion |
| `notifications` | `id`, `recipient_id`, `kind`, `actor_id`, `subject_id`, `text`, `created_at`, `read_at` | Self only, excluding blocked actors; app lists the last 7 days | Server triggers for friend requests/accepts, rivalry challenges/accepts/endings (including forfeits), and earned badges; `mark_notifications_read` changes only the caller's selected recent items |
| `badges` / `user_badges` | `badges`: `id`, `name`, `description`; `user_badges`: `user_id`, `badge_id`, `earned_at`, `expires_at` | Friends | Edge Function only |
| `rivalries` | `id`, `challenger_id`, `opponent_id`, `status` (pending, active, done), `days` (3, 7 or 14), `starts_at`, `ends_at`, `challenger_points`, `opponent_points`, `winner_id`, `forfeited_by` | Both parties; once accepted, friends of either party too when the two are friends | Challenger creates through `create_rivalry`; opponent accepts or declines through `respond_rivalry`; `settle_rivalries` closes it |
| `capture_tokens` | `token` (primary key), `user_id`, `expires_at`, `used_at` | Nobody (function only) | Edge Function only |
| `strikes` | `id`, `user_id`, `visit_id`, `reason`, `created_at` | Nobody (admin only) | Edge Function only |
| `reports` | `id`, `reporter_id`, `target_user_id`, `visit_id`, `feed_post_id`, `reason`, `created_at` | Nobody (admin only) | Any signed-in user |

**Friends board:** a security-definer function `friends_leaderboard(period)` returns the caller and their accepted friends with points for the period, rank and rank movement, highest first.

**Everyone board:** a security-definer Postgres function `everyone_leaderboard(period)` returns the top 100 and the caller's own row, with only public-card fields (`username`, `avatar_tone`, title, rank, rank movement, points, `streak_days`). It skips users with `show_on_everyone = false`, scoring turned off, or a block with the caller. Together with `public_cards(ids)` (people with a request or rivalry with the caller, or shown on Everyone) and `search_users(query)` (prefix search over Everyone; people who opted out are found only by exact username, as from an invite link), it is the only way anyone reads a non-friend's profile data. Cache or precompute it if it gets slow.

**Edge Functions:** `submit-receipt`, `issue-capture-token`, `review-visit`, `cleanup-photos`, `validate-profile`, `delete-account`.

**Postgres functions (RPC, security definer, keyed to the caller):** `get_my_profile`, `username_available`, `public_cards`, `search_users`, `friend_requests`, `blocked_users`, `send_friend_request` (accepts instead if the other person already asked), `respond_friend_request`, `remove_friend`, `block_user` (also ends live rivalries between the two), `unblock_user`, `set_title`, `profile_stats`, `friends_leaderboard`, `everyone_leaderboard`, `create_rivalry`, `respond_rivalry`, `forfeit_rivalry`, `my_rivalry_lock`, `dev_skip_rivalry_wait` (test accounts only). Server-only: `settle_rivalries`. Live rivalry scores update by trigger whenever a visit changes.

**App read adapters:** `block_feed()` assembles recent posts and public cards for any non-friend result participants, and persists discoveries; `list_notifications()` and `mark_notifications_read(ids)` supply the in-app inbox; `board_view(board, period)` wraps the existing boards and includes the caller's own row and the true gap to the next player even below the top 100; `rival_candidates(query)` searches eligible non-friends across the population and returns the nearest 20; `rivalry_records(ids)` returns public rivalry win/loss totals; `app_snapshot()` assembles the app's initial/refresh state, including server-computed profile stats, badge progress and rivalry locks. All display values come from the server. Realtime events on feed posts, notifications, friendships and rivalries invalidate the snapshot; raw event rows are never rendered. Refresh on foreground/reconnect and every 30 seconds also covers missed events, opt-outs and midnight changes.

`private.test_accounts` and `private.rivalry_wait_skips` have RLS and no client table grants. One existing development account was registered after checking `auth.users`; auth users are never created by these migrations.

**Scheduled jobs:** `cleanup-photos` hourly; `settle_rivalries` hourly at :05 (pg_cron). Rivalries end the hour they were accepted plus their length; the Power Day is still the US Central day after `ends_at`.

## Safety, privacy and store requirements

These are launch blockers: the App Store and Google Play reject social apps without them.

- **Age gate:** email sign-ups enter a birth year; block under 13. The code step has already created an auth account by then, so a blocked sign-up deletes it right away (no child's email is kept). `validate-profile` enforces the same rule on the server. Store only the year (`birth_year` stays null for Apple and Google sign-ups). Apple and Google sign-ups get no age question, by product decision. Known gap: a parent-managed child Apple ID or Google Family Link account can still get in. Mitigations: rate the app 13+ in App Store Connect and the Play Console so parental controls block it, and consider Apple's Declared Age Range and Google Play's Age Signals APIs (check their current availability and the state laws they cover) before launch.
- **Friends-only visibility:** visits, feed posts and profiles are visible only to accepted friends. The one exception is the Everyone leaderboard, which shows strangers only the public card (avatar, username, title, rank, points, earned badges), never anything that could locate or identify a user, such as a first name, chain, time or school. Users can opt out of Everyone in Settings.
- **Report and block:** every feed post and profile has a menu with Report and Block. Blocking removes the friendship and hides both users from each other everywhere.
- **Account deletion in the app:** Settings → Delete account calls `delete-account`, which removes the auth user, profile, visits, photos and friendships.
- **Privacy policy and terms:** hosted on fastfoodleague.live, linked from sign-up, Settings and both store listings.
- **Photos:** strip EXIF and location before upload; private bucket; short-lived signed URLs (5 minutes); deleted after 24 hours (7 days for held visits under review).
- **No live location:** feed posts show the chain and time but never a store address, so a post can't be used to find someone in real time.
- **Username and name filtering:** reuse the waitlist filter (normalize look-alike characters, collapse repeats, block slurs and joke names, check email domains). Run it on the server in a `validate-profile` check, not just in the app.
- **Notifications:** ask permission after the first logged receipt, not on first launch.

## Remaining work

Status as of December 20, 2026. Update this list as items finish; the Build order below keeps the acceptance checks.

**Done so far:** app screens and design, Supabase schema with RLS and the friends, leaderboard and rivalry functions (including one rivalry at a time and forfeit), email-code sign-in with the birth-year gate and server username filter, Resend email from `mail.fastfoodleague.live`, account deletion, report and block, daily reminder, privacy policy and terms on fastfoodleague.live. The Block frontend (map, scenery, day/night, gestures and animations, one building per chain) and its Supabase backend are connected, along with friends, boards, profiles, badges/title selection, rivalries and the social inbox. Sample data remains only for dev “Skip login”. Receipt scanning phase 1 is built (see item 5).

**Next, in order:**

1. **EAS development build — set up, waiting on Apple.** Done: `expo-dev-client`, `eas.json` (profiles `development` for devices, `development-simulator`, `preview`, `production`), the project linked to `@f1res-team/fast-food-league`, public Supabase settings stored as EAS environment variables for cloud builds, Expo packages on the patch versions `expo-doctor` expects, and an iOS simulator development build that installs and reaches the dev server. Remaining:
   - Enroll in the Apple Developer Program (paid; needed to install on a real iPhone, and later for TestFlight and the App Store).
   - Register the iPhone with `eas device:create`, then build the `development` profile and install it in place of Expo Go.
   - Real-device check of the Supabase-connected app with two accounts (friends, rivalries, blocks).
   - Then add Sign in with Apple and Google (needs the device build plus keys in the Supabase dashboard).
   - Every new native package (ML Kit, Apple/Google sign-in, push) needs a new development build before it works.
2. **Connect Supabase to the app — implemented.** Real accounts use Supabase for friends/search/requests, reports and blocks, The Block/feed, both leaderboard periods and boards with a pinned own row, profile statistics, badge display/title selection, and rivalry creation/responding/canceling/forfeiting/locks/dev wait skip. Both new migrations are applied to project `lenqylmflwujsmzgdcid`; its one existing auth user with a profile is registered in `private.test_accounts`. No auth users were created or deleted. Local PG17 scenarios, TypeScript, lint, tests and a web export pass; real iPhone/Android and signed-in browser acceptance are still pending.
   - **The Block backend — implemented:** `block_feed()` assembles self/friend activity from the last 7 days, checks blocks against both result participants, returns non-friend rivals only as public cards, and never returns spend/store numbers/photos or deletes history. The self-only `discovered_shops` table persists canonical chain names in order across devices and membership changes. Real accounts no longer read or write `ffl.block.*`; only the demo keeps a device-local neighborhood.
   - **In-app notifications — implemented for social events and badges:** self-only table, server event triggers, seven-day listing/read RPCs and bell count. Own-log notifications are created already read by `record_receipt` (receipt pipeline, item 5). Reported-receipt holds are not built yet.
   - **Realtime — implemented:** new feed/notification rows trigger RPC refreshes, with friendship and rivalry invalidation too; raw rows never supply UI content. Server-side chain normalization and parity tests keep shops consistent.
   - **Demo — retained:** dev “Skip login” keeps all sample gameplay and demo receipt logging. Real accounts scan real receipts and never award points locally.
3. **Badge rules — done.** The server awards all six badges (see Badges) through triggers on visits, friendships and scoring, applied to the hosted project and covered by local Postgres scenarios. They start firing once receipt scanning writes counted visits.
4. **Profile photos — built, waiting on a moderation service.** The app side (Settings → Profile photo, friends-only display), the storage buckets and policies, `friend_avatars()` and the `set-avatar` Edge Function are done, and the migration is live. Not yet working for real accounts because no moderation service is connected, and `set-avatar` refuses every photo until one is (fails closed). Remaining:
   - Decided December 20, 2026: AWS Rekognition moderates profile photos. Set up the AWS account, add its keys as Edge Function secrets, and connect Rekognition in `set-avatar`.
   - Add the service's keys as Edge Function secrets, then deploy `set-avatar` and the updated `delete-account` (both still undeployed), and test a real upload end to end.
   - Show friends' photos on the Rivals tab too (skipped while its redesign was uncommitted).
   - Needs a new development build (expo-image-picker, expo-image, expo-image-manipulator are native); the simulator build was started December 20, 2026.
5. **Receipt scanning pipeline — phase 1 live on the server; needs a new development build.** Decided: the phone reads the receipt with ML Kit now; the server reads the photo itself (check 5) before public launch. Built:
   - App: ML Kit (`@infinitered/react-native-mlkit-text-recognition`), the shared parser `src/lib/receipt/parse.ts` with per-chain tweaks in `chainRules.ts`, the capture token when the camera opens, the confirm sheet with the server's Power Day multiplier, 1000 px JPEG upload, and the counted / under review / already logged / couldn't verify answers (`src/lib/receipt/scan.ts`, `src/app/log.tsx`).
   - Server: migration `20261220060000_receipts.sql` (capture tokens, receipt fingerprints, attempts, strikes, `record_receipt`, `review_visit`, the receipts bucket) and the `submit-receipt` Edge Function with checks 1, 3, 4, 6, 7, 8, 11, 12 and 13 (`20261220070000_receipt_checks.sql`), points with the $30 cap and Power Day, holds, strikes, the feed post and the already-read own-log notification. `profiles.total_points` and `streak_days` are now kept up to date by a trigger on visits, and an hourly pg_cron job ends lapsed streaks. Covered by `tests/receipt-scenarios.sql` and `tests/receipt-parse.test.mjs`.
   - Photo cleanup: the project has no pg_net for an hourly HTTP job, so each `submit-receipt` call deletes a batch of expired photos (24 hours, 7 days for held visits) through the Storage API and clears `photo_path`. Move this to a scheduled function if traffic is too low to keep up.
   - Check 7 decodes the JPEG in the function (`jpeg-js`, about 50 ms CPU for a 1000×1400 photo) and hashes it with `_shared/phash.ts`. Check 12 reads the receipt text the phone sends, with rules in `_shared/receiptFormat.ts`; they only check the chain name, a total line and the number shapes for now. Tighten each chain's entry from real receipts. Check 13 is a trigger on `reports`: a friend's "Fake receipt" report holds a counted visit from the last 7 days (at most 5 holds per reporter a day).
   - Live-tested December 20, 2026 against the hosted project with a throwaway account (created and deleted through `delete-account`, which now also removes receipt photos): counted, reused token, no token, already logged, line math, photo before token, 48-hour window, format, edited re-photo, notification, photo cleanup.
   - Remaining: a new development build (ML Kit is native), and real-receipt testing on the device.
   - Fine for the friends beta: ML Kit on the phone reads the text, and the server's math and format checks plus friend reports catch cheating. The gap: the server trusts the text the phone sends, so someone who skips the app can send a real photo with made-up text that adds up.
   - Before public launch, in this order (tampering rejects then count as strikes):
     1. **Device attestation (check 2):** Apple App Attest and Google Play Integrity, both free. The server rejects anything not sent by the real app, which blocks typed fake text and uploaded AI images in one step.
     2. **Server read (check 5, the `serverRead` slot):** AWS Textract AnalyzeExpense (store, date, items, total), using the same AWS account as Rekognition. Reject when it disagrees with what the phone sent. It reads text only; it can't tell a real photo from an AI-made one.
     3. **Recapture detection (check 9):** catches a photo of a screen (for example an AI receipt shown on another phone): moiré, pixel grid, glare, no paper texture. Attestation and the server read both miss this.
     4. **Location check (optional, needs a product decision):** when the camera opens, confirm the phone is near a real restaurant of that chain. Cheap and strong, but it asks for location permission, which the app avoids today (see Safety). Never store or show the location.
     5. **AI-image detection (check 10):** only if cheating still gets through; attestation and recapture cover most of it.

**Before launch:**

6. **Push notifications** for friend logs and rivalries (push tokens, sending from the server, saving the Settings toggles).
7. **Launch prep.** Sentry, update the outdated Expo packages `expo-doctor` reports, then the TestFlight build, store listings, age rating and screenshots.

## Launch roadmap

How the app goes from a development build on one phone to the App Store. A development build still loads the app's code from the Mac running `npx expo start`; every build after it carries the code inside and runs on its own.

1. **Finish the features in the development build.** Receipt scanning, badge awards, push notifications, Sign in with Apple and Google, Sentry, each tested on a real iPhone.
2. **Preview build (optional).** `eas build --profile preview`: the same app with the code bundled in, no Mac or dev server needed. Installs from a link on registered phones (`eas device:create`), for a few friends to try.
3. **Production build and TestFlight.** `eas build --profile production` then `eas submit` uploads it to App Store Connect. Testers install through TestFlight from an invite link without registering their phones. The first external test group needs a short Beta App Review (about a day). Waitlist signups get invited here.
4. **App Store submission.** In App Store Connect: name, description, keywords, screenshots, the age rating questionnaire (13+), the App Privacy answers, and the privacy policy URL (`fastfoodleague.live/privacy`). Apple reviews it, usually within a day or two; social apps are often sent back once with questions.
   - Apple's reviewer can't receive email codes, so submission needs a review account that signs in with a fixed code (server-side allowlist, never enabled for other emails), described in the review notes.
   - Already covered for review: in-app account deletion, report and block on user content, the privacy policy, a minimum age of 13. Sign in with Apple is required because Google sign-in is offered.
5. **Release.** Publish on the App Store.
6. **Updates after launch.** JavaScript-only changes (screens, fixes, most features) ship as over-the-air updates with `eas update`, picked up the next time the app opens, with no review. Native changes (new native packages, permissions, the app icon) need a new production build and review.

**Android** follows the same steps through Google Play: a $25 one-time developer account, an internal testing track instead of TestFlight, then review.

## Build order and acceptance criteria

Build in this order; each step is done when its check passes on a real iPhone and a real Android phone.

1. **Project setup.** Expo + TypeScript + Expo Router, EAS development build, Supabase client, design tokens file, tab bar shell with placeholder screens.
   - Done when: the app installs from a dev build and all five tabs open.
2. **Auth and profiles.** Sign up with email code, Apple and Google; birth year gate for email sign-ups only; username with server-side filtering. If the app closes between the code and the username step, the next launch resumes sign-up where it stopped.
   - Done when: an under-13 birth year is blocked, a slur username is rejected by the server, and a valid user lands on the Feed.
3. **Friends.** Search by username, invite link, requests, accept, remove, block.
   - Done when: two test accounts can become friends and see each other; blocking hides both ways.
4. **Receipt capture.** Camera screen, ML Kit parsing, confirm sheet, compressed upload, `submit-receipt` with all server checks and points.
   - Done when: a real $12.47 receipt logs once for 12 points; the same receipt photographed again is rejected as already logged; a 3-day-old receipt is rejected; a $65 receipt is accepted, scores 30 and the confirm sheet says only $30 counts; the same receipt with an edited total is held; a photo of a receipt on a laptop screen is held; a request with made-up fields, no attestation or a reused capture token is rejected; a receipt whose items don't add up is held; none of the held receipts earn points or show in the feed.
5. **Feed and leaderboards.** Feed with Realtime, Hall of Shame and Everyone leaderboards, pinned own row.
   - Done when: friend B sees "A logged Taco Bell" within 5 seconds of A logging, and the board ranks by total points; a new account with no friends lands on Everyone and sees its own rank; a Everyone row shows no first name, chain, time or spend, even in the raw API response; turning off "Show me on the Everyone leaderboard" removes the user from everyone else's Everyone board; blocked users don't see each other there.
6. **Badges and titles.** Award rules, title picker on the profile.
   - Done when: a $30+ receipt awards Big Spender, and passing the #1 friend moves Drive-Thru Demon (test with seeded data).
7. **Rivalries.** Challenge with a length, accept, live head-to-head, settlement, Power Day.
   - Done when: a 3-day rivalry settles automatically; the next day the winner's $30 receipt scores 45 and the loser's scores 27; the day after that both score 30 again; a tie changes neither. Neither player can send or accept a challenge until the day after that; a second challenge is refused while one is out.
8. **Photo cleanup.** Hourly job deletes receipt photos older than 24 hours (7 days for held visits).
   - Done when: photos past their limit are gone from storage and `photo_path` is cleared; a held visit's photo is still there at 25 hours.
9. **Notifications.** Daily reminder at the user's chosen time, friend and rivalry pushes.
10. **Store readiness.** Report and block everywhere, account deletion, privacy policy links, app icon, splash screen, TestFlight build for the waitlist.

## Rules for Claude Code

- Use the design tokens from the Design system section; no hard-coded colors or font sizes in components.
- Never compute points, streaks or badges in the app. The app displays what the server returns.
- A receipt scores only if it passes every check in Fake receipt defense. Never add a score, weight or point threshold that lets a failed check through. Use only server-read fields for points, keep check settings out of the app, and never show users which check failed.
- Every Supabase table gets row-level security before any screen reads from it.
- Keep secrets (Supabase service role key, Sentry DSN for the server) out of the app bundle; the app only uses the public anon key.
