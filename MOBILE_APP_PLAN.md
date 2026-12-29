# Quizzzz Mobile App Plan (iOS & Android)

A practical two-phase roadmap to ship Quizzzz to both **iPhone (iOS)** and **Android** users without duplicating quiz scoring, security, or backend logic.

---

## Phase 1 — Installable Mobile App (PWA) *(Implemented)*

Users can install Quizzzz directly onto their home screen **today** with zero App Store / Play Store delay and automatic instant updates whenever you push to `main`:

- **Web App Manifest:** [src/app/manifest.ts](src/app/manifest.ts) (`display: "standalone"`, `#3e30d9` theme, `#f1f3f7` background, quick shortcuts for **Join a Quiz** and **Forms & Polls**).
- **App Icons:** [src/app/icon.tsx](src/app/icon.tsx) (`512×512`) and [src/app/apple-icon.tsx](src/app/apple-icon.tsx) (`180×180`) generated natively via Next.js.
- **Safe Service Worker:** [public/sw.js](public/sw.js) registered only in production by [src/components/layout/sw-register.tsx](src/components/layout/sw-register.tsx). Uses network-only fetch and never intercepts `/api/*` or `/auth/*`, so live quiz timers, scores, and auth sessions are never stale.
- **iOS Metadata & Safe Areas:** `viewport` (`themeColor`, `viewportFit: "cover"`) and `appleWebApp` configured in [src/app/layout.tsx](src/app/layout.tsx).

### How Users Install It
- **iPhone (Safari):** Open your live site → tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome):** Open your live site → tap **Install app** (or menu **⋮ → Add to Home screen / Install app**).

---

## Phase 2 — Native App Store & Google Play Packaging *(Next)*

Choose **Option A (recommended)** for speed and zero code duplication, or **Option B** only if you need fully native offline screens later.

### Option A (Recommended): Capacitor Wrapper
Wraps your live Vercel app (`https://quizzzzup.vercel.app`) into real native iOS and Android projects so every web bug fix and UI update ships instantly to mobile users:

1. **Create a separate `mobile/` folder** with `@capacitor/core`, `@capacitor/cli`, `@capacitor/ios`, and `@capacitor/android`.
2. Configure `capacitor.config.ts` with `server: { url: "https://quizzzzup.vercel.app", cleartext: false }` and `appId: "app.quizzzz.mobile"`.
3. Add native splash screen + icons (`@capacitor/assets`) matching `#3e30d9` and `Q` logo.
4. Build and test:
   - **Android:** `npx cap open android` → Android Studio → build signed `.aab` bundle for Google Play.
   - **iOS:** `npx cap open ios` → Xcode (macOS required) → archive and upload to TestFlight / App Store Connect.
5. *(Optional)* Add native **Haptics** (`@capacitor/haptics`) on answer tap/correct reveal and **Push Notifications** (`@capacitor/push-notifications`) for quiz invites.

### Option B: Full Native App (Expo / React Native)
Only needed if you later want offline quiz drafting or heavy native animations:
- Reuses existing Quizzzz server endpoints (`/api/auth/login`, `/api/join`, `/api/answer`, `/api/sync`, `/api/standing`, `/api/forms/[id]/submit`) and Supabase Auth.
- Uses **Ably** React Native SDK for real-time question/reveal events.
- Adds higher maintenance cost because UI must be built and kept in sync twice (Web + Mobile).

---

## Store Publishing Checklist (Phase 2)
- [ ] **Google Play Console account** (\$25 one-time fee)
- [ ] **Apple Developer Program account** (\$99/year)
- [ ] **Privacy Policy URL** hosted at `/privacy` (required by both stores)
- [ ] **App Store / Play Store screenshots** (phone + optional tablet)
- [ ] **Deep links** configured for `/play/[code]`, `/join?code=XXXXXX`, and `/f/[code]`
- [ ] **Demo account credentials** for Apple/Google app reviewers
