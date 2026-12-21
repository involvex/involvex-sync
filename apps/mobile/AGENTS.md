This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
bunx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
bunx expo start              # start the dev server
bun lint                     # lint (Bun native)
bun fmt                      # format (Bun native)
bun check                    # typecheck (Bun native)
bunx expo-doctor             # diagnose dependency and config issues
bunx expo install --fix     # fix incompatible package versions
```

Run `bun lint` and `bun check` before declaring any task done.

## Navigation & Routing

- This app uses a **manual tab bar**, not Expo Router file routes. Entry is
  [`App.tsx`](App.tsx) with [`src/components/TabBar.tsx`](src/components/TabBar.tsx)
  and screens under [`src/screens/`](src/screens/) (`home`, `files`,
  `commands`, `connection`, plus contextual `settings` opened from the header
  gear button). Keep non-screen code in `src/components`, `src/`, and
  `modules/`.
- Do not add `src/app/` Expo Router trees unless the project deliberately
  migrates; Expo Router docs still apply if that migration happens later.

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
