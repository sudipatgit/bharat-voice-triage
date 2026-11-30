# Hospital BAMS — Mobile App · v1.2

Native iOS + Android app built with the **React Native CLI** (no Expo):
**React Native 0.84.1 · React 19.2.3** · New Architecture · Hermes.

Every screen, navigation path and permission check is real. The data is not
yet: there is **no API layer**. Sign-in uses the demo accounts below, and lists,
figures and actions run on sample data (see "Wiring the backend").

---

## Demo credentials

Every account uses the same password and OTP:

| | |
|---|---|
| **Password** | `Demo@123` |
| **OTP** | `123456` |

| Account | Email | What you can explore |
|---|---|---|
| **Super Admin** ⭐ | `admin@meridian.org` | **Every page and all 12 modules.** Start here. |
| Leadership | `s.mehta@meridian.org` | Leadership Dashboard + all modules; only approval-type actions |
| Manager | `r.verma@meridian.org` | Module dashboards and most actions; shows the password-expiry banner |
| Supervisor | `p.nair@meridian.org` | No Leadership tab; 4 module dashboards; field actions |
| Site Engineer | `k.singh@meridian.org` | No dashboards; goes straight to task lists and actions |
| Viewer | `m.iyer@meridian.org` | 3 modules, view-only; must set a new password first (OTP `123456`) |

**Sign in:**
1. On the login screen, tap an account in the **Demo sign-in** panel. It fills in the email, password and security code.
2. Tap **Continue**.
3. Enter `123456` and tap **Secure sign in**.

You can also type the email and password yourself. The security code is the
one shown in the box.

---

## Run it

### Prerequisites
- **Node 22.11+**
- **Android:** JDK 17, Android Studio with Android SDK 36, and an emulator or device
- **iOS (macOS only):** Xcode 16+, Ruby + Bundler (for CocoaPods)
- The React Native environment setup guide: https://reactnative.dev/docs/set-up-your-environment

### Steps
```bash
npm install

# iOS only — install native pods
cd ios && bundle install && bundle exec pod install && cd ..

npm start            # Metro bundler (leave running)
npm run android      # in a second terminal
npm run ios          # macOS only
```

### Checks
```bash
npm test             # 7 end-to-end UI tests (see below)
npx tsc --noEmit     # strict type-check
npm run lint
```

`__tests__/App.test.tsx` signs in with the demo credentials above and opens
every page:
- the Leadership Dashboard
- each of the 12 modules: its dashboard, record list, record detail and create form
- Alerts and Profile, then sign-out

It also checks wrong-password and wrong-OTP rejection, and role gating
(Site Engineer, Leadership, Viewer's forced password change).

---

## Native setup already done

| | Android | iOS |
|---|---|---|
| App name | "Hospital BAMS" | "Hospital BAMS" |
| Bundle / package id | `org.snapfacility.hospitalbams` | set your Team + bundle id in Xcode |
| App icon | all densities + adaptive icon | 1024 universal (no alpha) |
| Splash (react-native-bootsplash) | shield mark on white (Android 12+ limits splash icons to ~192dp) | full AMTZ MediValley logo on white |
| Biometrics | `USE_BIOMETRIC` permission | `NSFaceIDUsageDescription` |
| Theme / orientation | light, portrait, edge-to-edge | light, portrait |

Icons are bundled by `@react-native-vector-icons/ionicons` through autolinking
(Gradle task on Android, podspec on iOS). No manual font steps are needed.

## Libraries

| Purpose | Package |
|---|---|
| Navigation | `@react-navigation/native` · `native-stack` · `bottom-tabs` (v7), `react-native-screens`, `react-native-safe-area-context` |
| Icons | `@react-native-vector-icons/ionicons` |
| Charts | `react-native-svg` |
| Gradient | `react-native-linear-gradient` |
| Biometric sign-in / secrets | `react-native-keychain` (Keychain / Keystore) |
| Preferences | `@react-native-async-storage/async-storage` v3 |
| Splash | `react-native-bootsplash` |
| Tests | `@testing-library/react-native` v14 + Jest |

---

## How access works (mirrors the web app's RBAC)

Access is driven **only by permission names from the web app's `permissions`
table**, e.g. `assets.view` or `complaints.update`. No roles are hard-coded.
`src/auth/session.tsx` exposes `can('permission.name')`, and `"*"` grants
everything.

| What | Permission |
|---|---|
| Leadership Dashboard tab | `dashboards.main.view` |
| Module appears in Modules | the module's `viewPermission` (e.g. `assets.view`) |
| Module's operational dashboard | the module's `dashboardPermission`. Without it, the user skips straight to the module's list and action pages. |
| Each action button | its own permission, e.g. Transfer → `asset_transfers.create` |
| Create forms | e.g. Raise ticket → `complaints.create` |

All 12 modules are defined in one file: `src/modules/registry.ts`.

### ⚠ Permission rows the web app still needs
These module-dashboard permissions **don't exist yet** in the web `permissions`
table (marked `// NEW` in the registry):

```
dashboards.calibration.view   dashboards.inventory.view   dashboards.procurement.view
dashboards.sales.view         dashboards.workforce.view   dashboards.training.view
```

Until they're added, only Super Admin sees those six dashboards.

## Wiring the backend

1. **Auth:** in `src/screens/LoginScreen.tsx`, replace `findDemoProfile` and
   the `DEMO_PASSWORD` / `DEMO_OTP` checks with the web app's endpoints:
   `/send-otp` (email + password + captcha), then OTP verify. Show the real
   captcha image from `/captcha`. Build the `Session` from the response, including
   the user's actual `permissions` array.
2. **Biometrics** (`src/auth/biometrics.ts`) already stores a secret behind Face ID or
   fingerprint in the Keychain/Keystore. Swap the demo token for the real
   refresh token; the server must still validate it.
3. **Data:** each screen loads through `useLoadable(load)`. Pass a real `load`
   function and the loading skeleton, pull-to-refresh and error/retry states already
   work.
4. **Actions & forms:** `RecordDetailScreen.run()` and `RecordFormScreen.submit()`
   mark where each POST goes.
5. Set `DEMO_MODE = false` in `src/config.ts`. That hides the Demo sign-in panel.
6. The API must still check permissions on every request. The app only hides
   what a user can't do.

## Not included yet
Push notifications, offline mode, QR/barcode scanning, file uploads, dark
mode, more than one language.
