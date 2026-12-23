# Fast Food League: App Build Spec

Dec 10, 2026 · Aarush Gupta · restructured Dec 20, 2026

> The source of truth for what the app is and how it behaves. Edit this file in place (never a copy) when the plan changes, commit it on its own as `docs: …`, and get it onto `main` so every worktree and agent sees it.

**Contents:** 1 Product · 2 Status and remaining work · 3 Tech stack · 4 Design system · 5 Screens · 6 Game rules · 7 Receipt pipeline and fake receipt defense · 8 Backend reference · 9 Safety, privacy and store requirements · 10 Launch and post-launch roadmap · 11 Acceptance checks · 12 Rules for agents

---

## 1. Product

Fast Food League is a social iPhone and Android app. Friends log their fast food runs with receipt photos and compete on a friends leaderboard (the Hall of Shame) and an Everyone leaderboard with every user on the app. The tone is a joke between friends: it "exposes" who eats the most fast food.

- **Audience:** high school and college students in friend groups. Minimum age 13.
- **Waitlist:** live at fastfoodleague.live (first name and email through Formspree). Waitlist signups become the first TestFlight and beta invites.

**MVP scope (build this):**

- Accounts, profiles and usernames
- Adding friends by username and invite link. The link is just `fastfoodleague.live`, the same for everyone; the share message adds "Add me: @username"
- Logging a purchase with a receipt photo taken in the app
- Two leaderboards ranked by points: Friends (Hall of Shame) and Everyone (public card only)
- The feed (The Block): where and when friends logged a purchase
- Badges and titles
- Streaks: a flame for days in a row, a fire ring on the avatar for long streaks
- A first-run invite screen, so new users bring friends before they see the feed
- 1v1 rivalries with a Power Day prize
- A daily reminder notification
- Profile photos (friends only, moderated)
- Friends chat: one-on-one text chat between accepted friends, filtered and moderated on the server
- Reactions: preset lines anyone can send to a player on the Everyone board (no free text with strangers)
- Report, block and in-app account deletion

**Out of scope for the MVP (do not build):** global or group chat; chat with non-friends; photos, voice or links in chat; rivalry trash-talk threads (maybe later); bank linking (Teller, Plaid); real-world prizes or gift cards; email receipt forwarding; location-based reminders; Power Hours (later); seasons and leaderboard resets; Receipt Court; Clean Streak leaderboard; dark theme; houses or group-vs-group; school, city or regional leaderboards (maybe later); year-end "Fast Food Wrapped".

---

## 2. Status and remaining work

Status as of December 20, 2026. Only unfinished work goes in "Remaining work"; remove items as they finish. Acceptance checks are in section 11.

**Built and live on Supabase project `lenqylmflwujsmzgdcid`:** every screen and the design; email-code sign-in with the birth-year gate and server username filter; Resend email; friends, search, requests, report and block; both leaderboards; The Block feed and in-app notifications with Realtime refresh; badges and titles; rivalries (one at a time, forfeit, Power Day); account deletion; the daily reminder; privacy policy and terms on the site; receipt scanning phase 1 (ML Kit on the phone, server checks 1, 3, 4, 6, 7, 8, 11, 12, 13); profile photos except moderation keys. Dev "Skip login" still runs on sample data only.

**Remaining work:**

1. **Development build on a real iPhone — waiting on Apple.** EAS is set up (`@f1res-team/fast-food-league`, profiles `development`, `development-simulator`, `preview`, `production`) and a simulator build works.
   - Until then, a free Apple account (Xcode Personal Team) installs builds on the owner's own iPhone, built locally with `xcodebuild` (`-allowProvisioningUpdates`, Release configuration for real speed). Limits: the app stops opening after 7 days, no push or Sign in with Apple entitlement (remove `aps-environment` from the generated `ios/` entitlements), no other people's phones.
   - Finish Apple Developer Program enrollment (paid; also needed for TestFlight and the App Store).
   - Register the iPhone with `eas device:create`, build the `development` profile and install it in place of Expo Go. It includes every native package so far (ML Kit, image picker, image manipulator). Every new native package needs a new build.
   - Check the app on the device with two real accounts: friends, rivalries, The Block.
   - Add Sign in with Apple and Google (needs the device build plus keys in the Supabase dashboard), then show their buttons on Welcome again; they are hidden for real accounts until then.
2. **Receipt scanning — test on the device.**
   - Scan real receipts on the device. Local test builds (`EXPO_PUBLIC_DEV_SKIP=1`) save what ML Kit read on every scan to `scan_debug` (raw lines with frames plus the parse result, deleted after 7 days) so a misread can be replayed against `parse.ts`; store builds never send it. Drop the table before launch. A test receipt shown on a laptop screen scanned and counted on December 20, 2026 (local Release build); real paper receipts are still untested.
   - Tighten each chain's format rules in `supabase/functions/_shared/receiptFormat.ts` from those receipts (today they only check the chain name, a total line and number shapes).
   - If traffic is too low for `submit-receipt` to keep up with photo cleanup, move cleanup to a scheduled function.
3. **Profile photos — waiting on AWS.** Decided December 20, 2026: AWS Rekognition moderates photos. `set-avatar` is already written for it.
   - Create the AWS account and an IAM user allowed only `rekognition:DetectModerationLabels`; add `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_REGION` as Edge Function secrets.
   - Deploy `set-avatar` (not deployed yet) and test a real upload on the device. Until then it refuses every photo (fails closed).

4. **Friends chat and reactions — live; chat tested, reactions untested.** Decided December 20, 2026: one-on-one friends chat and preset reactions on Everyone (section 6). Migration `20261221000000_chat.sql` applied and `send-message` deployed with `OPENAI_API_KEY` set, December 20, 2026.
   - Chat tested on the device with two real accounts, December 20, 2026.
   - Test reactions on the device: send one from Board → Everyone and check it arrives in the other account's notifications.

**Before launch:**

5. **Receipt anti-cheat, phase 2.** Phase 1 is fine for a friends beta. The gap: the server trusts the text the phone sends, so someone who skips the app can send a real photo with made-up text that adds up. Do these in order; tampering rejects then count as strikes:
   1. **Device attestation (check 2):** Apple App Attest and Google Play Integrity, both free. Rejects anything not sent by the real app, which blocks typed fake text and uploaded AI images in one step.
   2. **Server read (check 5, the `serverRead` slot in `submit-receipt`):** AWS Textract AnalyzeExpense (store, date, items, total), on the same AWS account as Rekognition. Reject when it disagrees with the phone. It reads text only; it can't tell a real photo from an AI-made one.
   3. **Recapture detection (check 9):** catches a photo of a screen, for example an AI receipt shown on another phone (moiré, pixel grid, glare, no paper texture). Attestation and the server read both miss this.
   4. **Location check (optional, needs a product decision):** when the camera opens, confirm the phone is near a real restaurant of that chain. Cheap and strong, but it asks for location permission, which the app avoids today (section 9). Never store or show the location.
   5. **AI-image detection (check 10):** only if cheating still gets through.
6. **Push notifications** for friend logs, rivalries and chat messages: push tokens, sending from the server, saving the Settings toggles.
7. **Launch prep:** Sentry; update the outdated Expo packages `expo-doctor` reports; TestFlight build; store listings, age rating and screenshots; a fixed-code review account for Apple (section 10).

---

## 3. Tech stack

React Native on Expo with Supabase as the whole backend. Everything fits free tiers at launch, except the planned paid receipt OCR.

| Layer | Choice | Notes |
| --- | --- | --- |
| App | Expo (SDK 58), TypeScript, Expo Router | Needs a development build (EAS), not Expo Go, because ML Kit is native. Bottom tabs plus a modal camera route |
| Camera | expo-camera | Live capture only. No photo library for receipts |
| Receipt text (phone) | Google ML Kit Text Recognition, on device (`@infinitered/react-native-mlkit-text-recognition`) | Free and offline. In phase 1 the server trusts this read |
| Receipt text (server) | AWS Textract AnalyzeExpense — **planned** | Becomes the only source of fields for checks and points (check 5). Paid past the free tier; the one planned exception |
| Device attestation | Apple App Attest, Google Play Integrity — **planned** | Proves `submit-receipt` calls come from the real app. Check current Expo docs for a supported module first |
| Image prep | expo-image-manipulator | Receipts: about 1000 px wide JPEG; profile photos: 512 px. Both drop EXIF and location |
| Profile photos | expo-image-picker (library or camera, square crop), expo-image for cached display | The only place the photo library is used |
| Photo moderation | AWS Rekognition `DetectModerationLabels` in the `set-avatar` Edge Function | IAM user limited to that one action |
| Database | Supabase Postgres | Row-level security on every table |
| Auth | Supabase Auth | Email 6-digit code; Sign in with Apple (required on iOS if any social login exists) and Google later. Email through Resend SMTP from `Fast Food League <noreply@mail.fastfoodleague.live>`, code-only template. Supabase caps auth email at 30 an hour; Resend's free plan allows 100 a day |
| Server logic | Postgres functions (RPC, security definer) and Edge Functions | All scoring, duplicate checks and validation run on the server, never in the app |
| Files | Supabase Storage, private buckets | `receipts` (deleted after 24 hours), `avatar-uploads` (drop folder) and `avatars` (approved) |
| Live updates | Supabase Realtime | Invalidates the app snapshot; raw rows are never rendered |
| Scheduled jobs | pg_cron | See section 8 |
| Push | Expo Notifications | Daily reminder is local on the phone; friend and rivalry pushes will come from the server |
| Crash reporting | Sentry free tier — **planned** | |
| Builds | EAS Build, TestFlight, Google Play internal testing | |

**Free-tier guardrails** (Supabase free: 500 MB database, 1 GB storage, 5 GB egress a month):

- Compress every receipt photo before upload and delete it after 24 hours. Keep only the extracted fields.
- Receipt photos are never shown in the feed.
- Free projects pause after 7 days with no activity; restore from the dashboard.

---

## 4. Design system

One theme, the Ketchup / Mustard / Lettuce palette (Color Hunt `#D90000` / `#FFEA93` / `#8DB355` / `#000000`); no dark mode. Screens sit on mustard; content sits on cream "paper" cards outlined in black ink, like stickers. `src/theme/tokens.ts` holds the live values; components never hard-code colors or font sizes.

### Colors

| Token | Value | Use |
| --- | --- | --- |
| `bg` | #FFEA93 | Mustard screen background, including sign-up |
| `surface` | #FFF8E1 | Cream cards, rows, inputs, tab bar |
| `surfaceSoft` | #FFE066 | Selected options, own leaderboard row, active tab pill |
| `text` | #000000 | Text, icons and every outline |
| `textMuted` | #5C5C5C | Timestamps, captions, inactive tabs, input placeholders |
| `primary` / `onPrimary` | #D90000 / #FFFFFF | Log button, primary buttons, your rivalry bar, rank 1 |
| `highlight` | #FFEA93 | Points chips, light text on dark cards |
| `win` | #8DB355 | Wins, Accept, visit stat icons |
| `moveUp` | #3F7A1E | Rank-up arrows (readable on cream) |
| `divider` | #EAD9A0 | Row separators |
| `camera` | #0D0D0D | Camera screen only |
| `fireCream`, `fireMustard`, `fireOrange`, `fireRed` | #FFF8E8, #F5C46B, #FF8A3D, #E65747 | Power Day fire on dark cards; `fireMustard` also draws the stakes screen's crack, VS and card ring |
| `fireInkRed`, `fireInkOrange` | #A3300A, #C2410C | Power Day fire on light cards (challenge rows), at least 4.8:1 on cream |
| `vsLeft`, `vsRight` | #E65747, #1F1A17 | The two halves of the stakes screen (you, then the rival) |
| `tugColors` | in `tokens.ts` | The Rivals tug-of-war illustration |

Other derived tints (locked badges, receipt paper, scrims) are in `tokens.ts`.

### Type

JetBrains Mono for the UI and Courier Prime for receipts, from `@expo-google-fonts`. Bold only for headings; elsewhere emphasis comes from Medium weight and color.

| Style | Font and size | Use |
| --- | --- | --- |
| Display | JetBrains Mono Bold 28 | Screen titles |
| Title | JetBrains Mono Bold 20–22 | Card titles, feed headlines, sheet titles |
| Body | JetBrains Mono Regular 14–15 | Feed text, descriptions |
| Label | JetBrains Mono Medium 13–14 | Section headers, chips, tab labels (12) |
| Number | JetBrains Mono Medium 28–40 | Scores and stats |
| Receipt | Courier Prime 14–16 | Anything printed on a receipt |

Support Dynamic Type: sizes scale with the system setting; layouts wrap instead of truncating.

### Shape, spacing and icons

- Spacing scale 4, 8, 12, 16, 20, 24. Screen side padding 20.
- Corner radius: 12 buttons, 16–20 cards, 24 hero cards, 32 feed cards, 999 chips and pills.
- Every cream container has a 2 px black outline. Shadows only on floating elements (tab bar, bottom sheets).
- Icons: Lucide, imported only from `@/components/icons` (add a deep-import line there for a new icon; lint enforces it). 2 px stroke, 24 px in the tab bar, 18–22 px elsewhere. No emoji in the UI.

### Motion

- React Native `Animated` and `LayoutAnimation` for everyday motion. Reanimated (UI thread) for the Power Day fire, the stakes screen's entrance and the new-rivalry step transitions.
- Every animation respects Reduce Motion: it jumps to the end state or doesn't run. Loops pause off screen. Settings → Motion → "Always animate" (off by default, saved on the device) keeps animations running with Reduce Motion on.
- Every cutscene skips to its end on a tap: the launch splash (jumps to its exit), the stakes screen, the accepted cutscene and the forfeit tear.
- Examples: the sign-in / sign-up switch slides its red pill; the tab bar's highlight pill slides between tabs; the leaderboard fades between boards and periods (each board and period is built once and kept); new-rivalry steps slide like a stack push (forward from the right, back from the left, 300 ms).

### Tab bar

- A floating cream capsule (2 px outline, soft shadow), inset 16 from the edges, just above the bottom safe area. Screens scroll underneath it.
- Five equal slots, always labeled: Feed, Board, the camera button, Rivals, You. The camera is a 52 px red circle (accessibility label "Log a receipt") that opens the camera as a full-screen modal.
- Active tab: a `surfaceSoft` pill that slides to the selected tab, with `accessibilityState.selected`. Inactive: `textMuted`.
- Shown on tab screens; hidden on the camera and pushed screens.

---

## 5. Screens

Routes live in `src/app/`. Four tabs plus the camera modal.

### Feed: The Block (`/(tabs)/feed`)

A fictional illustrated neighborhood.

- **Title:** dashed road underline and a smiling fries carton on wheels. The road draws in, the fries bounce into place and three rays pop (0.6 s, once per launch; still on return or with Reduce Motion).
- **Map:** each newly discovered chain gets a permanent lot, and different spellings of one chain share it. Shops cluster along branching streets, scenery fills the view at every zoom, recent visitors float above shops and a car drives through. Day and night art crossfade. Reduce Motion keeps the scene still.
- **Selected shop:** its visits with names, dates, times and points.
- **All activity:** visits, badges and rivalry results, newest first.
- **Active rivalry strip** after the posts; tap it to open Rivals.
- **Actions:** swipe to coast, touch to stop, pinch or +/− to zoom, recenter on the selected shop; tap a shop or use the arrows to browse; switch day/night; open chats (dot when unread) and notifications. Tap a post for the friend's profile; long-press for Report and Block.
- **Empty (no friends):** "Nobody's eaten. Suspicious." with Invite friends, plus "See who's on the app", which opens the Board.

### Board: Hall of Shame (`/(tabs)/board`)

- **Title:** "Hall of" plus a red rubber stamp reading SHAME (tilted slightly counterclockwise) and a disappointed fries character. On the first open after each launch the stamp slams down from enlarged and invisible with a small bounce and the fries hop once (0.64 s, no loop).
- **Controls:** Friends / Everyone switch, then "This week" and "All time" chips. Opens on Friends when the user has friends, otherwise Everyone.
- **Podium** (left to right #2, #1, #3): avatar, name, and a block with the big rank number and points. #1 has the tallest red block, a crown and the streak line ("14 day streak"); #2 is mustard, #3 cream.
- **Rows from #4** in one outlined card: rank, avatar, name ("Jake" on Friends, "@jakeyb" on Everyone) with the streak flame, rank movement since yesterday (green "▲2", red "▼1" or "–"), points.
- **Own row** is highlighted. Off screen, a floating card pins above the tab bar: "#2,006 · You", "Log 1 receipt to climb" (the fewest $30 visits that would pass the next player), points and a red progress bar toward the next rank.
- Friends ends with a "Find your friends" search pill. Friends: tap for the profile. Everyone: tap for the public card (with reactions and "Report or block"), long-press for Report and Block.
- **Empty Friends board:** "A league of one. Invite people." with Invite people, or after the user shared their link or sent a request, "Invites sent. Now we wait." with Invite more people. Both add "See where you rank on Everyone".

### Log: camera (`/log`, full-screen modal)

- Dark camera view, receipt guide frame with corner marks, hint text, flash, shutter, close.
- After capture: a cream bottom sheet with the parsed receipt in Courier Prime and the points it earns, plus Rescan and Log it. Details in section 7.

### Rivals (`/(tabs)/rivals`)

- **Title:** "Rivals" with a red underline and two fries crossed like swords under red clash marks. First visit after each launch: the underline draws on, the fries swing into an X, the clash marks burst (about 0.6 s, no loop).
- **Active rivalry card:** a tug-of-war illustration of two fries characters (`RivalryTug`), avatars, points so far, who leads and by how much, a line like "One $16 order flips it", and a Rivalry options menu with Forfeit.
- **Incoming challenges** with Accept and Not now; **your outgoing challenge** with Cancel; **past rivalries** tagged Won, Lost, Tie or Forfeit. Challenge rows read "[length] · winner gets a Power Day" with the animated Power Day text (`PowerDayText` with `onLight`).
- **Accepting** plays the stakes cutscene (`/rivalry/accepted`, full-screen, fades in) with "[length] · The clock starts now", then returns to Rivals after 1.6 s or a tap.
- **New rivalry** button in the header only when a rivalry can be started and the empty card isn't showing. When the user is locked (section 6, Rivalries), New rivalry is hidden and Accept is greyed out.
- **Empty:** "No enemies yet." with "Start your first rivalry" (or "No rivalry running." with "Start a rivalry" after past ones).

### You (`/(tabs)/you`)

- **Title:** "You" with a red underline and a tilted snapshot of the winking fries mascot (line draws in, photo pops, flash once per launch, 0.6 s).
- Profile card (avatar, name, username, chosen title; tap the title to pick another earned badge).
- Stats: total points, Friends rank ("–" with no friends), Everyone rank, runs, total spent, top chain.
- Badge grid. Locked badges show progress, or their own short requirement ("$30+ order", "#1 this week"). Tapping a badge opens a sheet with status, how to earn it and whether it's kept.
- Add friends button. Settings (gear): profile photo, reminder time, notifications, "Show me on the Everyone leaderboard", privacy policy, blocked users, sign out, delete account.

### Other screens

- **Welcome / sign-in / sign-up** (`/(auth)/welcome`): mustard background, a Sign in / Sign up switch with a sliding red pill, the logo, first name and email fields, then Google and Apple buttons (hidden for real accounts until they work). Then `/email` (code), `/birth-year` and `/username`; `/auth` is where the email link lands. Auth rules are in section 6.
- **First-run invite:** the first screen of a brand-new account, shown in place of the tabs (no route, so sign-up lands on it in one transition). Title "Bring your crew", a line explaining the Hall of Shame is just you and your friends and that until they join you're ranked against everyone, then the invite link (Share, Copy) and username search. No back button. Footer "Skip for now" until the user shares, copies or sends a request, then "Done". Both go to the Feed. Returning sign-ins skip it.
- **Friend profile** (`/friend/[id]`): avatar, title, name; stat strip (points, rank, record against you, run count and top chain); tiles for total spent and spent per run; the live head-to-head if you're rivals. Challenge button (or the lock reason), a Message button in the header, menu with Report and Block.
- **Chats** (`/chats`): friends you've messaged, newest first, each with the last line and an unread dot; then the rest of your friends under "Start a chat". No friends: "Nobody to talk to. Yet." with Add friends.
- **Chat** (`/chat/[id]`): friend's avatar and name (tap for the profile), menu with Report and Block. Messages newest at the bottom, a time label when 15 minutes pass between messages, a composer pinned above the keyboard with a counter near 300 characters. Long-press a friend's message to report it. A refused message stays in the composer with the reason underneath.
- **New rivalry** (`/rivalry/new`, modal), three steps that slide like a stack:
  1. "Who's your rival?": pick a friend or a player from Everyone (skipped when started from a profile). See Rivalries for who can be picked.
  2. "How long?": 3 days, 1 week (default) or 2 weeks.
  3. **"The stakes"**, the full-screen `Versus` screen, cross-faded in. The top ~60% splits along a jagged 7-segment crack: you on the left (`vsLeft`) with avatar, name, title, points and rivalry record; the rival lower on the right (`vsRight`) in cream; a tilted "VS" on the crack. A black stakes card with a mustard ring overlaps the split: "WINNER TAKES", ⚡ "1.5x POWER DAY", "Winner earns 1.5x points for a day. Loser gets 0.75x." Below: "[length] · Most points wins" and "CHALLENGE [NAME]".
     - Entrance (~2.1 s, once, one UI-thread clock): halves slide in, the crack draws segment by segment, your profile drops in and the rival's rises with a bounce, VS slams in, the screen shakes once with a Medium haptic, then the card, terms and button rise. Fire loops start at 1.9 s. A tap skips to the end; the button works only after that.
- **Power Day text** (`PowerDayText`): a fire gradient sweeps through the letters, embers rise behind them and the ⚡ pulses. Standalone it opens with a reveal (springs in, shakes, bursts embers). On the stakes screen the reveal is off: the sweep runs every 2 s and the ⚡ pulses to 1.18x every 1.6 s, starting at 1.9 s. `onLight` switches to the ink palette for cream cards.
- **Add friends** (`/friends`): username search plus the invite link (Share, Copy).
- **Notifications** (`/notifications`), **Settings** (`/settings`), **Blocked users** (`/settings/blocked`): same system.

**App-wide states:** before the first data loads, a spinner; if that first load fails, a full-screen error with Try again and Sign out. Once data is on screen, a failed background refresh shows only a small "Couldn't refresh · Try again" pill at the top.

---

## 6. Game rules

### Scoring

**Launch rules.** These rules remain active until the [approved daily scoring update](#daily-scoring-update) ships.

Points are money spent, $1 = 1 point, up to $30 a visit. The goal is more visits, not bigger orders, so one huge order can't buy the top spot (most high schoolers spend under $20 a run).

| Rule | Value |
| --- | --- |
| Points per counted visit | Order total in dollars, capped at $30, times the active multiplier, rounded to the nearest whole point |
| Multiplier | 1x normally; 1.5x on a Power Day; 0.75x the day after losing a rivalry. Power Hours later |
| Over $30 | Accepted and logged; the confirm sheet says only $30 counts ("$42.18 order · only $30 counts · +30 pts") |
| Base points, daily visit cap | None |
| Receipt age | Purchased within the last 48 hours, not in the future |
| Minimum total | $1 |

Examples: $4.50 → 5, $12.47 → 12, $65 → 30. On a Power Day $12.47 → 19 and $65 → 45. Total spent on a profile is real money, so it can exceed points. Multipliers live in one server config so they're easy to tune. A fake receipt must never score (section 7).

### Leaderboards

Two boards. Friends is where people know each other; Everyone exists so nobody starts alone.

**Both boards:**

- Ranked by points for the period, highest first: "This week" (since Monday 12:00 AM US Central) or "All time". Ties go to whoever reached the score first. Totals never reset in the MVP.
- Only counted visits score. An account with scoring off (3 strikes) is left off both boards.
- The user's own row is always visible, pinned when off screen, with the gap to the next player.
- Rank movement since yesterday: rank at 12:00 AM US Central today minus rank now, computed from counted visits (no snapshot job). New players today show none.

**Friends (Hall of Shame):** the user and accepted friends: name, points, streak, movement; tap for the full profile.

**Everyone:** every user who hasn't opted out, in one board (not split by place).

- Top 100 plus the user's own row wherever they are ("#1,284").
- Each row is a **public card** only: avatar color and initial, username, title, rank, movement, points, streak, earned badges. Never first name, birth year, visits, chains, times, spend or feed activity. Tapping opens the card larger; there is no full profile for non-friends.
- Long-press for Report and Block. Blocked users are hidden from each other here too.
- Settings switch "Show me on the Everyone leaderboard" (on by default) removes the user from everyone else's view; they still see their own rank.
- Anyone on Everyone can be challenged to a rivalry. No messaging with strangers, only reactions (below). Friend requests go through username search and invite links.
- Usernames are public here, so the server-side username filter (`validate-profile`) is a launch blocker.

### Streaks

- Days in a row (US Central calendar days) with at least one counted visit, ending today or yesterday. Breaks after a full day with none. Held visits count only once released.
- The server keeps `profiles.streak_days` (trigger on visits, plus the hourly `lapse-streaks` job). The app only displays it.
- From 2 days: a flame and the count beside the name on both boards, and "N-day streak" on profiles and the public card.
- From 7 days: a fire ring around the avatar. On profiles and the public card it slowly spins with a pulsing glow; in lists it stays still. Reduce Motion shows it still.
- Streaks don't change points. Thresholds are one config value each.

### Badges

Six badges, awarded only by the server from counted visits. Earning one posts "earned <badge>" to friends' feeds and notifies the owner. Any earned badge can be the title under the name.

| Badge | How to earn it | Kept? |
| --- | --- | --- |
| Big Spender | One order of $30 or more (the real total) | Permanent |
| Baja Blast Addict | 5 Taco Bell runs within any 7 days | Permanent |
| Loyal Soldier | 10 runs at one chain | Permanent |
| The Tourist | Runs at 10 different chains | Permanent |
| Drive-Thru Demon | #1 on your own friends board this week, with at least one friend on it and more than 0 points | Moves: expires (and the title clears) when someone passes you or the week rolls over without you on top; taking #1 back earns it again |
| Heavyweight Champ | #1 on Everyone, all time, more than 0 points (hidden or scoring-off players don't count) | One holder in the app; moves to whoever passes you |

- Visible on a friend's profile and on the public card (`player_badges`). Players hidden from Everyone show badges only to friends; blocked players see none.
- Chains match by identity (section 7), so "McDonalds" and "McDonald's" are one chain.
- Each player is judged on their own friends board, so people in different groups can both hold Drive-Thru Demon. The hourly `refresh-weekly-badges` job clears it at the Monday rollover.
- Checks run when a visit is counted, held, released or removed; when friends are added, removed or blocked; and when scoring turns off or on. Permanent badges stay even if the earning visit is later removed.

### Rivalries (1v1)

- A user challenges a friend or any player on Everyone and picks 3 days, 1 week or 2 weeks. The other player must accept; the clock starts on accept and ends that hour plus the length.
- Whoever earns more points during the rivalry wins. A tie has no winner.

**One rivalry at a time**, so a Power Day never lands inside a rivalry:

- One active rivalry and one outgoing challenge per player; any number incoming.
- No sending or accepting until the multiplier day from the last rivalry is over (the US Central day after it ended, win or lose). A tie has no multiplier day and no wait.
- Players in a rivalry or waiting out a multiplier day can't be challenged.
- Accepting cancels every other pending challenge either player is part of. The challenger can cancel a pending challenge.
- Lock messages (Rivals and friend profiles): "One rivalry at a time. Finish the one with Maya first.", "Your challenge to Maya is still waiting. Cancel it to challenge someone else." (blocks sending only), "Your Power Day is tomorrow / ends at midnight. New rivalries open after it." Enforced by `create_rivalry` and `respond_rivalry`; `my_rivalry_lock()` tells the app why.

**Picking a rival:** a Friends / Everyone switch (Friends first when the user has friends). Everyone has username search, "Close to your level" (nearest points) and "Random rival" (one of the nearest 20). Left out: friends (on the Everyone side), the user, blocked players, anyone in a rivalry or waiting out a multiplier day. Players who already challenged the user show "Challenged you already".

**Rivals who aren't friends** see only each other's public card plus their rivalry record, shown as "@username" everywhere (challenge cards, rivalry card, feed strip, notifications), never by first name, and tapping them opens nothing.

- Only players shown on Everyone can challenge or be challenged by non-friends; opting out turns this off both ways.
- One challenge out at a time also stops spamming strangers.
- Their results don't post to the feed. Everything else works the same.

**Forfeit:** either player can give up from the rivalry card after a confirmation sheet. It ends at once with the scores so far, the other player wins, and it counts as a normal loss (Power Day, 0.75x day, wait). Past rivalries tag it "Forfeit". Server: `forfeit_rivalry`.

**Stakes: the Power Day.** On the US Central day after a rivalry ends:

- Winner's counted visits earn **1.5x**; loser's earn **0.75x**; a tie changes nothing. Example: a $30 order earns 45 for the winner, 23 for the loser (22.5 rounds up).
- Applied after the $30 cap, rounded to a whole point. Held visits get the multiplier of their capture day if released.
- Power Day points count on leaderboards and badges, never toward a rivalry (none can be running).
- No joke titles or other stakes for now.

**Testing:** dev builds show "Skip wait (dev)" during a multiplier-day wait. It calls `dev_skip_rivalry_wait`, which works only for accounts in `private.test_accounts`, and drops only the wait (the multiplier still applies).

### The feed (The Block)

- Shops appear in discovery order, each on a randomized lot beside an existing one; the first discovery seeds the layout so shops stay put. Repeat visits use the same lot. Real accounts store the ordered chain list on the server (`discovered_shops`); only the demo keeps it on the device.
- Post types: a friend logged a purchase ("Jake logged Taco Bell", "Today · 2:13 AM", points), earned a badge, or a rivalry ended. Never the receipt photo, order total or store address.
- Visits, avatars, badges and rivalry results leave the feed 7 days after posting; restaurants stay on the map. Expiry doesn't change points, badges, records or standings.
- Every logged receipt also adds a notification for its owner ("You logged Taco Bell · $12.47 · +12 pts"), created already read so the bell stays quiet. Tapping it opens The Block.
- In-app notifications expire after 7 days, unread or not, and stop counting toward the bell.
- Long-press any post for Report and Block.

### Friends chat

- One-on-one, text only, between accepted friends. No group or global chat, no photos, voice or links.
- Messages are written only by the `send-message` Edge Function, which refuses (in order):
  1. Not friends (including blocked pairs): "You can only message friends."
  2. Over the limits: 300 characters; 20 messages a minute; after 5 refused messages in 10 minutes, sending pauses for 10 minutes ("Chat is paused for a few minutes.").
  3. Slurs and hate words, including their abbreviations and letter-swap spellings ("nga", "fgt", "nibba"), using the same normalization as the username filter (look-alikes, repeats, spaced-out letters). The AI check misses short abbreviations, so they live in this list. Mild swearing between friends is allowed.
  4. Contact info: links, emails, phone numbers and "add me on" app handles (Snapchat, Instagram, Discord and so on): "Links, numbers and social handles can't be sent." This stops a stranger who got accepted from moving someone to another app.
  5. AI check: OpenAI's free Moderation API (`omni-moderation-latest`). A flagged message is refused ("That message can't be sent. Keep it friendly."), except self-harm and self-harm intent: those are delivered, because a friend asking for help should get through, and the sender sees a note pointing to 988 (call or text). Self-harm instructions are refused. If the check is configured but fails, the message isn't sent ("Couldn't send. Try again."). Without `OPENAI_API_KEY`, steps 1 to 4 still run.
- Every refusal is logged in `message_rejections` (sender, recipient, step and AI categories, never the text).
- Messages are deleted after 30 days. Unfriending or blocking hides the whole conversation from both people at once; it's gone for good when the messages expire.
- Long-press a friend's message for Report: the report stores a copy of that message, so it survives the 30-day expiry. Report and Block are also in the chat menu.
- Unread: a dot on the Feed's chat button and on each conversation. Opening a conversation marks it read. No read receipts or typing indicator.

### Reactions (Everyone)

- The public card on Everyone has five preset lines: "Nice streak", "Coming for your spot", "Respect the grind", "Absolute legend", "Eat a vegetable". No free text with strangers.
- `send_reaction(target, reaction)` adds a notification for the target ("@jakeyb sent you “Coming for your spot”"). One reaction per player a day, 20 a day in total. Not to yourself, blocked pairs, or players hidden from Everyone (unless you're friends).
- Unwanted reactions: Report or Block the sender from the card.

### Profile photos

- Settings → Profile photo: choose from the library or take one (square crop), or remove it. The app resizes to 512 px JPEG.
- Upload goes to the private `avatar-uploads/{user_id}/` folder, then `set-avatar` checks it with Rekognition. Any moderation label at 50% confidence or more rejects it: explicit or suggestive content, swimwear or underwear, violence, gore, drugs, tobacco, alcohol, gambling, rude gestures, hate symbols. Rejected uploads are deleted and the user sees "That photo can't be used. Pick a different one." Approved photos are copied to `avatars/{user_id}/{uuid}.jpg` and set as `profiles.avatar_path`.
- Fails closed: if moderation isn't configured or errors, nothing is published. Ten tries a day; each check is logged in `avatar_checks` (labels only, never the photo).
- **Friends only:** the owner and accepted friends see it (`friend_avatars()` plus storage policies, excluding blocked pairs). Strangers, stranger rivals, search results and requests see the color-and-initial avatar.
- Deleting the account removes both folders.

### Daily reminder

- One local notification a day at a time the user picks (default 9:00 AM): "Any runs yesterday? Log the receipt before it gets lost." Can be turned off.
- The permission prompt appears after a logged receipt or when the user turns the reminder on, never on first launch. If notifications are blocked, Settings shows "Allow notifications", which opens the phone's settings.

### Accounts and sign-in

- Email sign-up: first name and email → 6-digit code → birth year (under 13 blocked) → username.
- Apple and Google (once built) ask only what those apps always ask: no email code and no birth year. A new account then picks a username (first name comes from the account); an existing one goes straight in.
- Sign out parks the session on the phone for 2 days instead of revoking it; signing in again with the same email within that time skips the code. A different email, sign-up, or a park older than 2 days revokes it and sends a code.
- Sign-up first checks whether a finished account already has that email (`account_exists`) and says "An account already exists. Try signing in instead." without sending a code.
- Asking for another code within a minute says how many seconds to wait.
- If the app closes between the code and the username step, the next launch resumes sign-up where it stopped.

---

## 7. Receipt pipeline and fake receipt defense

The phone reads the receipt; the server decides whether it counts. The app never writes points.

### Pipeline

1. **Capture.** The camera opens from the center tab button with a receipt-shaped guide frame. Live capture only. When it opens, the app gets a one-time capture token (`capture_token` RPC).
2. **Read on the phone.** ML Kit returns text; `src/lib/receipt/parse.ts` (per-chain tweaks in `chainRules.ts`) extracts chain, store number, date, time, total, order number and whether delivery fees appear.
   - Total = the line with "TOTAL" that isn't "SUBTOTAL", or the largest currency amount near the bottom.
   - Supported chains to start: McDonald's, Taco Bell, Chick-fil-A, Wendy's, Burger King, Sonic, Whataburger, Popeyes, KFC, Subway, Chipotle, Raising Cane's, Jack in the Box, Arby's, Panda Express, Five Guys, In-N-Out, Dairy Queen, Domino's, Pizza Hut, Slim Chickens (added Dec 22, 2026).
   - Receipts that don't print the chain's name (some franchises print only a store number) are named by a menu item only one chain sells (`supabase/functions/_shared/signatures.ts`, shared by the phone's parser and the server's format check). Name printed wins; items from two chains name neither. Add only items no other chain sells.
3. **Confirm.** A receipt-style sheet: "Taco Bell · $12.47 · 2:13 AM · +12 pts", using the server's multiplier (`receipt_multiplier`). It's a preview; the server's result is final. Only Log it or Rescan; values aren't editable. A missing required field shows "Couldn't read the receipt" with Rescan.
4. **Upload.** About 1000 px JPEG to `receipts/{user_id}/{uuid}.jpg`, then call `submit-receipt` with the fields, the receipt text, the storage path and the capture token (plus a device attestation once check 2 exists).
5. **Server checks and scoring** in `submit-receipt` and `record_receipt`: every check below must pass; required fields present; supported chain; 48-hour window; total at least $1. Points = total capped at $30 × multiplier, rounded. The full total is stored either way. Then the visit row, the feed post and the owner's notification. Held visits score 0 and get no feed post unless released.
6. **Answers in the app:** counted, under review, already logged, or couldn't verify (`src/lib/receipt/scan.ts`, `src/app/log.tsx`).
7. **Notify** friends and the rival by push — planned (Remaining work 5).
8. **Expire.** Photos are deleted through the Storage API (never by deleting `storage.objects` rows) and `photo_path` cleared after 24 hours, or 7 days for held visits. There is no pg_net for a scheduled HTTP job, so each `submit-receipt` call deletes a batch of expired photos.

Kept forever: chain, store number, total, purchase time, points, fingerprint hash, photo perceptual hash, and which checks failed. Never the photo.

**Chain identity:** every chain name goes through `src/lib/chains.ts` before it's stored or shown. Spellings of one restaurant ("McDonalds", "MCDONALD'S #1234", "McD") get one identity and the official display name; unknown chains merge on spelling (case, accents, punctuation, trailing store numbers). A database trigger canonicalizes `visits.chain`. Its SQL aliases are generated from the TypeScript with `node scripts/chain-sql.mjs`; when the rules change, generate a **new** migration and keep the PG/TypeScript parity tests passing.

### Fake receipt defense

**Rule: a receipt earns points only if it passes every check.** No risk score, no weighting, no "count it but watch it" tier. Order size, caps and standing never relax a check. A failed check ends in one of:

- **Reject:** clear proof of cheating or a broken request. Only the failure is stored; the user sees an error.
- **Hold:** suspicious but not proven (camera photos and OCR can be wrong). Saved with 0 points, no feed post, no badge or rivalry credit, until a review releases it.

**Threats:** fake or edited receipts (AI generators, Photoshop, HTML templates, a real receipt with a changed total) photographed on a screen or printout; reusing one real receipt more than once or across friends; calling `submit-receipt` directly with made-up data.

**Why not just AI detection:** receipts are flat, plain images that generators fake well; detectors miss new models and photos of screens; a live camera photo of a fake has no generator watermark. Detection is one layer, not the defense.

| # | Check | How | Fails as | Status |
| --- | --- | --- | --- | --- |
| 1 | Rate limit | At most 10 submissions per user per hour | Reject | Live |
| 2 | Real app, real device | Apple App Attest or Google Play Integrity on every call | Reject | Planned (phase 2, first) |
| 3 | Live capture token | Issued when the camera opens; tied to the user, single use, 5 minutes | Reject | Live |
| 4 | Photo exists | Object exists, belongs to the user, uploaded after the token was issued, JPEG of 20–400 KB | Reject | Live |
| 5 | Server reads the photo | Server OCR (Textract) parsed with the same chain rules; only server-read fields used for checks and points; disagreement with the app = tampering | Reject | Planned (phase 2, second) |
| 6 | Exact reuse | SHA-256 of `chain\|store_number\|date\|time\|total\|order_number` (normalized) in unique `receipt_fingerprints`. Message: "This receipt was already logged." | Reject | Live |
| 7 | Edited reuse | 64-bit pHash of the photo (`_shared/phash.ts`, `jpeg-js` decode, ~50 ms CPU); Hamming distance ≤ 6 to any photo from the last 30 days, any user | Hold | Live |
| 8 | Shared receipt | Same chain, store number and purchase time (within 1 minute) as another user's visit | Hold | Live |
| 9 | Screen or print recapture | Classifier for photos of screens (moiré, pixel grid, glare, bezels) and printouts | Hold | Planned (phase 2, third) |
| 10 | AI-generated or edited | AI-image detector plus a Content Credentials (C2PA) check | Reject (C2PA) / Hold (detector) | Planned, only if needed |
| 11 | Line-item math | Items + tax = total within $0.05; tax 0–12% of subtotal; no readable item lines fails | Hold | Live |
| 12 | Receipt format | Chain name, total line and number shapes match the chain's pattern (`_shared/receiptFormat.ts`); tighten from real receipts | Hold | Live, loose |
| 13 | Reported visit | A friend's "Fake receipt" report on a counted visit from the last 7 days (at most 5 holds per reporter a day; trigger on `reports`) | Hold, points taken back, feed post removed | Live |
| — | Optional location check | Phone near a real restaurant of that chain when the camera opens; never stored | Hold | Needs a product decision |

Failure codes are saved in `check_failures` so reviews and tuning can see what tripped.

**Review (MVP):** the developer reviews held visits in the Supabase dashboard (`status = held`, photo kept 7 days) and releases or removes them with `review_visit`. Unreviewed held visits stay at 0 points once the photo expires. No in-app moderation UI in the MVP.

**Penalties:** each removed visit is a strike. 2 strikes in 30 days: every new submission is held. 3 strikes: scoring off and the account leaves both boards. Once checks 2 and 5 exist, tampering rejects (checks 2, 3, 5) count as a strike immediately.

**Don't teach cheaters:** never say which anti-cheat check failed. Rejections say "Couldn't verify this receipt"; holds say "Under review. Points are added if it checks out." Honest mistakes get exact messages with the fix, checked on the phone before sending (`readProblem` and `ruleProblem` in `src/lib/receipt/scan.ts`): which field couldn't be read (restaurant, date, time or total), a chain that isn't supported, a receipt over 48 hours old, a future date, a total under $1, and 10 receipts an hour. "Already logged" and the hourly limit come from the server's `check_receipt` before the confirm sheet. Every one of these shows before the points sheet, never after Log it; only connection errors and the vague anti-cheat outcomes come after.

**Later (not MVP):** an in-app review queue, or Receipt Court where friends review held receipts.

---

## 8. Backend reference

Supabase project `lenqylmflwujsmzgdcid`. Migrations in `supabase/migrations/`, Edge Functions in `supabase/functions/`. Every table has RLS; only the server writes points, visits and badges.

### Tables

| Table | Key columns | Read | Write |
| --- | --- | --- | --- |
| `profiles` | `id` (= auth id), `username` (unique), `first_name`, `avatar_tone`, `avatar_path`, `title_badge_id`, `total_points`, `streak_days`, `last_visit_day`, `created_at` | Self and accepted friends (others only through public-card functions) | Created by `validate-profile`; self changes only `avatar_tone`; title via `set_title`; `avatar_path` only by `set-avatar`; points and streak by triggers |
| `profile_private` | `id`, `birth_year` (null for Apple/Google), `reminder_time` (null = off), `show_on_everyone` (default true), `scoring_enabled` (false after 3 strikes) | Self | Self: `reminder_time`, `show_on_everyone`; rest by the server |
| `friendships` | `id`, `requester_id`, `addressee_id`, `status` (pending, accepted, blocked), `created_at`; one row per pair; for a block the requester is the blocker | Both parties (a block row only the blocker) | Only through the friend RPCs |
| `visits` | `id`, `user_id`, `chain`, `purchased_at`, `points`, `status` (counted, held, removed), `created_at` (capture time; decides the board period) | Self; friends see counted visits | Server only |
| `visit_details` | `visit_id`, `user_id`, `store_number`, `total_cents`, `order_number`, `photo_path`, `check_failures`, `fingerprint`, `multiplier`, `held_points`, `phash` | Self (friends get only summed spend via `profile_stats`) | Server only |
| `capture_tokens` | `token`, `user_id`, `expires_at`, `used_at` | Nobody | Server only |
| `receipt_fingerprints` | `hash` (unique), `visit_id`, `created_at` | Nobody | Server only |
| `receipt_attempts` | per-submission log for the rate limit | Nobody | Server only |
| `strikes` | `id`, `user_id`, `visit_id`, `reason`, `created_at` | Nobody (admin) | Server only |
| `feed_posts` | `id`, `visit_id`, `user_id`, `kind` (logged, badge, rivalry_result), `created_at` | Self and friends, excluding blocks with the author or either rivalry participant; app reads the last 7 days via `block_feed` | Server only |
| `discovered_shops` | `user_id`, `chain_key`, `chain`, `discovery_order` | Self | `block_feed` appends first appearances; removed only with the account |
| `notifications` | `id`, `recipient_id`, `kind` (adds `reaction`), `actor_id`, `subject_id`, `text`, `created_at`, `read_at` | Self, excluding blocked actors; last 7 days | Server triggers (friend requests/accepts, rivalry challenges/accepts/endings/forfeits, badges, own logs); `mark_notifications_read` |
| `badges` / `user_badges` | `id`, `name`, `description` / `user_id`, `badge_id`, `earned_at`, `expires_at` | Friends (others via `player_badges`) | Server only |
| `rivalries` | `id`, `challenger_id`, `opponent_id`, `status` (pending, active, done), `days` (3, 7, 14), `starts_at`, `ends_at`, `challenger_points`, `opponent_points`, `winner_id`, `forfeited_by` | Both parties; once accepted, friends of either when the two are friends | `create_rivalry`, `respond_rivalry`, `forfeit_rivalry`, `settle_rivalries` |
| `reports` | `id`, `reporter_id`, `target_user_id`, `visit_id`, `feed_post_id`, `message_id`, `message_text` (copied by a trigger, only from a message the target sent the reporter), `reason`, `created_at` | Nobody (admin) | Any signed-in user |
| `messages` | `id`, `sender_id`, `recipient_id`, `body` (1–300), `created_at`, `read_at` | Both people while they're friends, last 30 days | `send-message` only; `read_at` via `mark_chat_read` |
| `message_rejections` | `sender_id`, `recipient_id`, `step`, `categories`, `created_at` (never the text) | Nobody (admin) | `send-message` |
| `avatar_checks` | per-check moderation log (labels, never the photo) | Nobody | `set-avatar` |
| `private.test_accounts`, `private.rivalry_wait_skips` | dev-only allowlist and skips | No client grants | Admin |

Auth users are never created by migrations.

### Functions

**Edge Functions:** `submit-receipt` (receipt checks and scoring, photo cleanup), `set-avatar` (Rekognition moderation; not deployed yet), `validate-profile` (username and name filter, age rule, profile creation), `delete-account` (removes the auth user, profile, visits, friendships, messages and all storage folders), `send-message` (chat filters, AI moderation, rate limits, cleanup of messages older than 30 days). Shared code in `_shared/` (`server.ts`, `phash.ts`, `receiptFormat.ts`).

**RPCs (security definer, keyed to the caller):**

- Profile and auth: `get_my_profile`, `username_available`, `account_exists`, `set_title`, `profile_stats`.
- Friends: `public_cards`, `search_users` (prefix search over Everyone; opted-out players only by exact username), `friend_requests`, `blocked_users`, `send_friend_request` (accepts instead if the other already asked), `respond_friend_request`, `remove_friend`, `block_user` (also ends live rivalries), `unblock_user`, `friend_avatars`.
- Boards: `friends_leaderboard(period)`, `everyone_leaderboard(period)` (top 100 plus own row, public-card fields only; skips opted-out, scoring-off and blocked), `board_view(board, period)` (own row and true gap even below the top 100), `player_badges`.
- Rivalries: `create_rivalry`, `respond_rivalry`, `forfeit_rivalry`, `my_rivalry_lock`, `rival_candidates(query)` (nearest 20 eligible), `rivalry_records(ids)`, `dev_skip_rivalry_wait` (test accounts only).
- Feed and inbox: `block_feed()`, `list_notifications()`, `mark_notifications_read(ids)`.
- Chat and reactions: `chat_list()` (last message and unread count per friend), `mark_chat_read(other)`, `send_reaction(target, reaction)`.
- Receipts: `capture_token`, `receipt_multiplier`, `record_receipt` (called by `submit-receipt`), `review_visit` (admin).
- `app_snapshot()`: one call that assembles the app's whole state (profiles, boards, feed, stats, badge progress, rivalry locks, avatar paths, candidate records).

`everyone_leaderboard`, `public_cards` and `search_users` are the only ways to read a non-friend's profile data.

**Triggers:** visits keep `profiles.total_points` and `streak_days` current, update live rivalry scores and run badge checks; friendship and scoring changes run badge checks; `visits.chain` is canonicalized; `reports` runs check 13; social events create notifications.

**Scheduled jobs (pg_cron, hourly):** `settle-rivalries` at :05, `refresh-weekly-badges` at :07, `lapse-streaks` at :09. Rivalries end the hour they were accepted plus their length; the Power Day is the US Central day after `ends_at`.

### How the app loads data

- Real accounts load everything through `app_snapshot()` (one request), then sign photo URLs if needed.
- Refresh triggers: Realtime events on feed posts, notifications, friendships and rivalries (batched within 100 ms), app foreground, reconnect, and every 30 seconds in the foreground. Superseded reads are cancelled. Raw Realtime rows are never rendered.
- Chat loads separately from the snapshot: `chat_list()` for the list and the Feed dot, and the last 30 days of one conversation straight from `messages` (RLS). New messages arrive over Realtime on `messages`.
- All display values come from the server. Dev "Skip login" uses local sample data only and never touches Supabase; its chat stays on the device.

---

## 9. Safety, privacy and store requirements

Launch blockers: the App Store and Google Play reject social apps without them.

- **Age gate:** email sign-ups enter a birth year; under 13 is blocked. The code step already created an auth account, so a blocked sign-up deletes it immediately (no child's email kept). `validate-profile` enforces the same rule. Only the year is stored (null for Apple and Google, which get no age question by product decision). Known gap: a parent-managed child Apple ID or Family Link account can get in; rate the app 13+ so parental controls block it, and consider Apple's Declared Age Range and Google Play's Age Signals APIs before launch.
- **Friends-only visibility:** visits, feed posts, profiles and profile photos are visible only to accepted friends. The one exception is the Everyone public card (avatar color and initial, username, title, rank, points, streak, earned badges), never anything that could locate or identify someone (first name, chain, time, school). Users can opt out of Everyone.
- **Report and block** on every feed post, profile and chat message. Blocking removes the friendship and hides both users from each other everywhere, including their chat.
- **Chat:** friends only, text only, filtered and AI-moderated on the server (section 6, Friends chat). Strangers can only send preset reactions. Messages expire after 30 days.
- **Account deletion in the app:** Settings → Delete account calls `delete-account`.
- **Privacy policy and terms** at fastfoodleague.live (`/privacy`), linked from sign-up, Settings and both store listings.
- **Photos:** EXIF and location stripped before upload; private buckets; receipt photos never shown to other users and deleted after 24 hours (7 days when held).
- **No live location:** posts show chain and time, never a store address. The app asks for no location permission today.
- **Username and name filtering:** the waitlist filter (look-alike characters normalized, repeats collapsed, slurs and joke names blocked, email domains checked), run on the server in `validate-profile`. Usernames also get the chat slur list, abbreviations included; first names don't, since some are real names (Nga).
- **Notifications:** permission asked after the first logged receipt, not on first launch.

---

## 10. Launch roadmap

A development build still loads code from the Mac running `npx expo start`; every later build carries the code inside.

1. **Finish features in the development build:** receipt scanning, push notifications, Apple and Google sign-in, Sentry, each tested on a real iPhone.
2. **Preview build (optional):** `eas build --profile preview`, installable from a link on registered phones (`eas device:create`) for a few friends.
3. **Production build and TestFlight:** `eas build --profile production`, then `eas submit` to App Store Connect. Testers install through TestFlight without registering phones. The first external group needs a short Beta App Review (about a day). Waitlist signups get invited here.
4. **App Store submission:** name, description, keywords, screenshots, the 13+ age rating questionnaire, App Privacy answers, privacy policy URL. Review usually takes a day or two; social apps are often sent back once with questions.
   - Apple's reviewer can't receive email codes, so submission needs a review account that signs in with a fixed code (server-side allowlist, never enabled for other emails), described in the review notes.
   - Already covered: in-app account deletion, report and block, the privacy policy, minimum age 13. Sign in with Apple is required because Google sign-in is offered.
5. **Release** on the App Store.
6. **Updates:** JavaScript-only changes ship over the air with `eas update` (picked up on next open, no review). Native changes (new native packages, permissions, the icon) need a new build and review.

**Android** follows the same steps through Google Play: $25 one-time developer account, internal testing track instead of TestFlight, then review.

### Receipt experience before launch

Keep the launch rules in sections 6–7. Test the full journey on real paper, from opening the scanner to seeing the result. Aim for under 10 seconds on a typical successful scan. This is a proposed target, not a measured result. Record first-try accuracy, rescans, abandoned attempts and time spent capturing, reading, confirming and submitting. Use aggregate diagnostics without storing extra receipt content.

- Test long, faded, folded and glare-covered receipts, cash payments with change, and totals printed on the next line. Compare the preview with the paper, including restaurant, purchase date, time and final total. Itemized details can help verification but users shouldn't have to enter their order.
- If a field is missing locally, guide the retake (“Include the date and time near the top”). Keep server verification failures generic. Check that cash tendered never replaces the actual total when a label is unclear.
- If photo preparation is slow, test preparing the JPEG locally during confirmation. Wait for **Log it** to upload. Preserve retry without a retake for connection errors, server verification and duplicate protection.

### Post-launch updates to evaluate (Dec 21, 2026)

These are separate release ideas for after launch. They do not change MVP behavior, acceptance criteria or shipping dates. Choose timing from beta feedback and give each major update its own announcement. Measure whether groups keep logging over several weeks, including people who only open FFL when they have a receipt.

#### Restaurant ownership

- Each chain on your Block gets a rooftop flag with the profile photo of whoever has the most counted visits among you and your current friends over the rolling last 30 days. Use an avatar fallback. Keep the 7-day activity feed separate from the 30-day ranking.
- Tap the flag for that chain’s visit leaderboard. Tap the building for recent activity as usual. Keep the incumbent on a tie. Decide how to resolve an initial tie before release. No qualifying visits means no flag.
- Lower the old flag and raise the new one when the lead changes. Transfer the chain-specific owner badge immediately, including when visits age out or are removed. Multiple flags are possible. Keep ownership scoped to the viewer’s friend group since different Blocks can have different leaders. No points, multipliers or other competitive benefits.

#### Walking friends

- Only accepted friends walk the fictional streets. Tap one to open their profile. Use illustrated characters with optional customization. Their movement never represents real locations.
- Show boxing gloves during a rivalry with you, a crown for the weekly friends leader, and a flame trail during Power Day. Consider a championship belt, streak accessories and a moving box for new friends. Accessories follow current status.
- Friends can wave, enter shops or walk out with a bag. Rivals can shadowbox. Keep signs and flags tappable, simplify the scene at low zoom and offer still poses with Reduce Motion.

#### Receipt reminders and easier logging

- Explore optional on-device geofences around supported restaurants. After a short stay, a local reminder can open the scanner directly. Limit repeat alerts, avoid drive-by triggers and test missed or delayed alerts. Never store or share location history. Keep logging fully usable without location permission.
- Evaluate digital receipts, email imports and automatic transaction detection separately. Check consent, coverage, proof of purchase and duplicate handling across sources. A transaction alone may lack item details. Keep the camera available.

#### Daily scoring update

**Approved for post-launch on Dec 21, 2026. Implementation pending.** This replaces per-visit scoring when released. Preserve previously earned scores.

- **Visit bonus:** The first counted visit of the day earns 10 base points. Later visits that day earn no additional visit bonus. No counted visits means zero points.
- **Spending bonus:** Earn 0.5 base points per dollar on the first $30 of combined counted spending across all restaurants that day. A receipt crossing $30 earns points only on the portion below the cap. Subsequent valid visits still log and contribute their full amounts to spending history, even when they earn zero points.
- **Rivalry multiplier:** Apply the same multiplier to both bonuses for the entire day. Normal and tied results use 1×, the winner gets 1.5× and the loser gets 0.75× on the day after settlement. Existing rivalry timing and eligibility rules stay in place. Streaks remain cosmetic.
- **Daily total:** For a day with at least one counted visit, calculate `round((10 + 0.5 × min(daily spending in dollars, 30)) × day multiplier)`. Keep cents through the calculation and round the cumulative score to the nearest whole point, with halves rounded up. Each visit earns the difference between the new and previous rounded daily totals. Splitting a bill cannot increase the total.
- **Day boundary:** Use the US Central capture day, consistent with Power Days. A held receipt earns nothing until released. On release or removal, recompute the affected day's total using that day's multiplier and remaining counted visits.
- **Receipt preview:** Show the visit bonus, eligible spending, multiplier and points added. When the cap is reached, explain that the visit still logs. The server determines the final score.

| Day | Multiplier | Maximum daily points |
| --- | ---: | ---: |
| Normal | 1× | 25 |
| Power Day | 1.5× | 38 |
| Penalty day | 0.75× | 19 |

**Power Day example**

| Receipt | Newly eligible spending | Visit bonus | Spending bonus | Points added after multiplier | Running score |
| --- | ---: | ---: | ---: | ---: | ---: |
| $12 | $12 | 10 | 6 | 24 | 24 |
| $8 | $8 | 0 | 4 | 6 | 30 |
| $15 | $10 | 0 | 5 | 8 | 38 |
| Any further valid receipt | $0 | 0 | 0 | 0 | 38 |

Before rollout, compare the new formula against historical counted visits for spending versus rank, repeat winners and split orders. Test the daily reset, held receipts, removals and simultaneous submissions.

#### Seasons, discoveries and collectibles

- Try a six-week season with fresh standings, themed decorations, accessories and a shareable recap of restaurants, rivalries, flags and badges. Preserve all-time standings and past seasons. A season boundary is a natural time to introduce a tested scoring change.
- Hide encounters in existing scenery, including a raccoon, a UFO, a streetlight blackout and a pond creature. Later explore weather, seasonal events and hidden landmarks in the outskirts. Discoveries should work on small Blocks.
- Separate permanent collectible badges from temporary titles and ownership. Examples include Fry Heist (find the raccoon in three places), By a Fry (win by one point without a forfeit), Lights Out (trigger the blackout), Takeout (spot the UFO), Déjà Vu (repeat a nonzero final score against the same rival) and First Frost (build the seasonal snowman). Hide secret requirements until discovery, show actual ownership percentages and let players pin three favorites. Cosmetic only.

#### Local partnerships and gift cards

- Pilot donated gift cards with a local restaurant when there is an active local audience. Explore a sponsored storefront, limited badge, optional discount and seasonal event. Support independent restaurant identities before promising a local storefront. Report only aggregate engagement and redemptions. Donated cards are a reward budget, not revenue.
- Keep real-world rewards independent of spending, visit frequency, streaks, flags and leaderboard position. Explore free trivia, creative events or Block discoveries that require no purchase. Confirm sponsor commitments, eligibility, age protections, promotion rules, platform requirements and fraud controls before announcing prizes.

---

## 11. Acceptance checks

Each area is done when its check passes on a real iPhone and a real Android phone.

1. **Setup:** the app installs from a dev build and all five tabs open.
2. **Auth and profiles:** an under-13 birth year is blocked, a slur username is rejected by the server, a valid user lands on the Feed, and closing the app between the code and username steps resumes sign-up.
3. **Friends:** two test accounts can become friends and see each other; blocking hides both ways.
4. **Receipts:** a real $12.47 receipt logs once for 12 points; the same receipt again is "already logged"; a 3-day-old receipt is rejected; a $65 receipt scores 30 and the sheet says only $30 counts; the same receipt with an edited total is held; a request with made-up fields, no attestation or a reused capture token is rejected; a receipt whose items don't add up is held; a photo of a receipt on a laptop screen is held (needs check 9); no held receipt earns points or shows in the feed.
5. **Feed and boards:** friend B sees "A logged Taco Bell" within 5 seconds; boards rank by points; a new account with no friends lands on Everyone and sees its rank; an Everyone row shows no first name, chain, time or spend, even in the raw API response; opting out removes the user from everyone else's Everyone board; blocked users don't see each other there.
6. **Badges:** a $30+ receipt awards Big Spender; passing the #1 friend moves Drive-Thru Demon (seeded data).
7. **Rivalries:** a 3-day rivalry settles automatically; the next day the winner's $30 receipt scores 45 and the loser's 23; the day after, both score 30; a tie changes neither; neither can send or accept a challenge until after the multiplier day; a second challenge is refused while one is out.
8. **Photo cleanup:** photos past their limit are gone from storage with `photo_path` cleared; a held visit's photo is still there at 25 hours.
9. **Chat:** two friends message each other live; a slur, a phone number and a link are each refused with the right line; unfriending hides the conversation from both; a reported message keeps its text in `reports`; a reaction from Everyone arrives as a notification and a second one the same day is refused.
10. **Notifications:** the daily reminder fires at the chosen time; friend and rivalry pushes arrive.
11. **Store readiness:** report and block everywhere, account deletion, privacy policy links, app icon, splash screen, TestFlight build for the waitlist.

Local tests (`npm test` in `app/`) cover receipt parsing and checks, the chat filter, social, badge, receipt and chat scenarios on PG17, and snapshot extras. The receipt server was live-tested on December 20, 2026 with a throwaway account (counted, reused token, no token, already logged, line math, photo before token, 48-hour window, format, edited re-photo, notification, photo cleanup).

---

## 12. Rules for agents

- Read this file before planning a feature. Keep it current: update section 2 when work finishes, and commit PRD changes on their own (`docs: …`) onto `main`.
- Use the tokens in `src/theme/tokens.ts`; no hard-coded colors or font sizes. Icons only from `@/components/icons`. No emoji in the UI.
- Never compute points, streaks or badges in the app. The app shows what the server returns.
- A receipt scores only if it passes every check in section 7. Never add a score, weight or threshold that lets a failed check through. Keep check settings out of the app and never show users which check failed. Once check 5 exists, use only server-read fields for points.
- Every table gets row-level security before any screen reads it.
- Secrets (Supabase secret/service key, AWS keys, server Sentry DSN) never go in the app bundle, `.env` files committed to git, or chat. The app uses only the Supabase publishable key.
- Hosted changes (migrations, function deploys, SQL that writes) need the owner's approval. Run `npx tsc --noEmit`, `npx expo lint` and `npm test` from `app/` before calling work done.
