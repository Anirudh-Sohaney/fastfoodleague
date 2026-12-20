This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Product spec — read first

`docs/PRD.md` is the single source of truth for Fast Food League: scope, game rules, receipt pipeline, data model, safety requirements and build order. Read it before planning or building a feature.

- Edit `docs/PRD.md` in place when the plan changes; never fork a copy into another file or worktree.
- Commit PRD changes on their own (e.g. `docs: update PRD …`) and get them onto `main`, so other worktrees and agents see them after `git pull` / `git rebase main`.
- Design decisions made after the PRD was written override its Design system section: Color Hunt palette `#D90000` / `#FFEA93` / `#8DB355` / `#000000`, JetBrains Mono (bold only for headings), Courier Prime for receipts. `src/theme/tokens.ts` holds the live values.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Icons

Import Lucide icons from `@/components/icons`, never from `lucide-react-native` directly. To use a new icon, add a deep-import line to `src/components/icons.ts` (`export { default as Name } from 'lucide-react-native/icons/kebab-name';`). The package entry loads all ~2,000 icon modules, which dev builds send to the phone on every reload. `npx expo lint` enforces this; type imports such as `LucideProps` are allowed.
