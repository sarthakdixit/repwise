# Releasing Repwise

A checklist for the first Google Play release, and the answers the Play Console asks for.
Sources for Google's rules: [Publish your health app](https://developer.android.com/health-and-fitness/guides/health-connect/publish/declare-access)
and [Health Connect policy FAQs](https://support.google.com/googleplay/android-developer/answer/12991134).
Google changes its forms from time to time, so check wording against the live pages.

## 1. Before you build

- [ ] **Fill in who is responsible.** Edit `DEVELOPER_NAME` and `CONTACT_EMAIL` in `src/lib/privacy.ts`.
- [ ] **Build the hostable policy:** `npm run privacy` writes `docs/privacy-policy.html` and `.md`.
- [ ] **Host `privacy-policy.html` at a public web address** (GitHub Pages, Netlify, your own site…).
      Use that same address in the Play listing. Google requires it to match the policy shown in the app
      (User tab → Privacy policy).
- [ ] **Crash reporting (optional).** See section 3. Without a DSN the app sends nothing.
- [ ] **Identifiers.** Android package `com.srthkdixit.gym_hop`, iOS bundle ID `srthk.repwise`, and the Expo `slug`
      (`gym_hop`) must match your EAS project. Don't change the package after publishing.
- [ ] Build: `npx eas-cli@latest build --profile production --platform android`

## 2. Google Play: Health Connect

In Play Console, open your app → **Policy and programs → App content**, then complete:

1. **Health apps declaration** (includes the Health Connect questions).
2. **Data safety**.
3. Add the privacy policy address from step 1.

### Health Connect permissions to declare

Repwise only **reads** these. It never writes to Health Connect. Suggested wording for each purpose box:

| Permission | Why the app needs it |
| --- | --- |
| `READ_STEPS` | Shows the user's step count for today beside their daily step goal on the Home screen. |
| `READ_ACTIVE_CALORIES_BURNED` | Shows the active calories the user burned today on the Home screen. |
| `READ_TOTAL_CALORIES_BURNED` | Shows the total calories the user burned today (including resting) next to the active figure. |

Also state, truthfully as the app works today: the data is displayed only, is not stored by the app, and is not shared,
sold, or used for advertising. The app does not use background access or read history.

**Prominent disclosure.** Before Android's permission screen the app shows a message ("Repwise reads your steps and
calories burned from Health Connect… stays on your phone and is never shared"), and the Home card repeats it.
Google may ask for a short screen recording that shows this message, the permission screen, and the data on the Home tab.

**Known limitation.** Health Connect's permission screen has a "privacy policy" link. Tapping it opens Repwise, not
the policy page itself. The policy is in the app under User → Privacy policy, and at your hosted address. If a review
asks for the link to land on the policy, that needs extra native work.

### Data safety answers (matches what the app does today)

| Question | Answer |
| --- | --- |
| Health and fitness data (steps, calories, workouts) | **Not collected.** It is processed on the phone and never sent off it. |
| Crash logs | **Collected only if you enable crash reporting** (section 3). Not shared. Encrypted in transit. |
| Personal info, location, contacts, photos, device IDs | Not collected. |
| Data deletion | Users delete everything by uninstalling, or workout history in the User tab. |

If you turn crash reporting on, also answer that crash logs are collected for "App functionality" and are not optional.

## 3. Crash reporting (Sentry)

The app is ready; it just needs a project of yours.

1. Create a free project at sentry.io (platform: React Native) and copy its **DSN**.
2. Set it as `EXPO_PUBLIC_SENTRY_DSN`: for cloud builds as an EAS environment variable, for local builds in
   `.env.local` (see `.env.example`). A DSN is not a secret.
3. In the Sentry project's settings, switch on **Prevent Storing of IP Addresses** (the privacy policy says the app
   does not attach an IP address).
4. Reports only come from **release builds**; development builds and the web version never send anything.

What is sent: the error message and stack trace, app version, phone model and OS version. Breadcrumbs are limited to
taps and navigation. No screenshots, no workout or health data, no user details.

Optional, for readable stack traces in release builds: add Sentry's Expo config plugin (`@sentry/react-native/expo`)
with your organization and project, and provide `SENTRY_AUTH_TOKEN` to the build. This is not set up yet because it
needs your Sentry account.

## 4. Offline photos

- Photos for 85 common workouts (all the starter routines and the usual staples) are **inside the app** (~3.4 MB),
  so they show with no signal. The list is in `src/data/bundled-photos.ts`.
- Any other workout in one of your routines is **downloaded in the background** the first time the app sees it, and
  kept on the phone afterwards.

## 5. Accessibility

Done in code: every control has a spoken label, card titles are headings, tap targets are at least 40–48 points,
the rest timer is a timer (not a live region that reads every second), and animation respects the phone's
"reduce motion" setting. Large display numbers stop growing at 1.2× so they can't overflow; body text follows the
system font size.

Please still check on a phone before release: TalkBack (Android) / VoiceOver (iOS) through the flow
Home → start a workout → finish, and the largest system font size on the Home, play and editor screens.
