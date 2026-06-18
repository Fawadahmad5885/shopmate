# Build Shopmate APK

Guide to build an installable **Android APK** that talks to your **local dashboard API** (`shopmatedashboard` on port 3000).

## Before you build

1. **Dashboard running** on your PC (same as dev):

   ```powershell
   cd shopmatedashboard
   npm run dev
   ```

2. **API URL** — the APK must reach your PC over Wi‑Fi. Get your LAN IP (`ipconfig` → Wi‑Fi IPv4), e.g. `192.168.1.42`.

3. **Supabase** — already in `app.json` → `extra` (or use `EXPO_PUBLIC_*` in `.env`).

## Set API URL for the build

Create or edit `shopmate/.env`:

```env
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.42:3000/api
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
```

Replace `192.168.1.42` with your PC’s IP. This value is **baked into the APK** at build time.

> Phone and PC must stay on the **same Wi‑Fi** when using a local API. For a deployed API later, rebuild with your public URL (e.g. `https://api.yoursite.com/api`).

## Build APK (EAS — recommended)

```powershell
cd shopmate
npm install
npx eas-cli login
npx eas build --platform android --profile preview
```

- **`preview`** profile outputs an **APK** (see `eas.json`).
- Build runs on Expo servers; download link appears in the terminal or [expo.dev](https://expo.dev).
- Install on device: download APK → allow “Install unknown apps” → open.

First time only: EAS may ask to configure the project — accept defaults.

## Build APK locally (optional)

Requires Android SDK / Android Studio on your machine:

```powershell
cd shopmate
npx eas build --platform android --profile preview --local
```

Or after `npx expo prebuild`:

```powershell
npx expo run:android --variant release
```

APK path (typical): `android/app/build/outputs/apk/release/app-release.apk`

## After install

1. Phone on same Wi‑Fi as PC; dashboard running (`npm run dev`).
2. Open `http://YOUR_LAN_IP:3000/api/health` in the phone browser → should return `ok`.
3. Open Shopmate → log in → test Stock / Customers.

## Profiles

| Profile | Output | Use |
|--------|--------|-----|
| `preview` | APK | Side-load / internal testing |
| `production` | AAB (Play Store) | Store release |
| `development` | Dev client | Debugging only |

Play Store: `npx eas build --platform android --profile production`

## Env in Expo / APK

Yes — add to **`shopmate/.env`** (not only dashboard `.env`):

```env
EXPO_PUBLIC_API_BASE_URL=http://YOUR_LAN_IP:3000/api
```

Rebuild the APK after any change. Expo bakes `EXPO_PUBLIC_*` at **build time**; editing `.env` later does nothing until you rebuild.

Supabase can stay in `app.json` → `extra` (already set) or use `EXPO_PUBLIC_SUPABASE_*` in `.env`.

`app.json` has `"usesCleartextTraffic": true` so Android allows `http://` to your local API.

## Voice: “Network request failed”

Voice calls `POST {API_BASE_URL}/voice/transcribe` then `/voice/structure` on your **PC** (dashboard), not Supabase.

| Cause | What to do |
|-------|------------|
| Wrong API URL in APK | Set `EXPO_PUBLIC_API_BASE_URL` to PC Wi‑Fi IP (`ipconfig`), **rebuild** APK |
| HTTP blocked on Android | `usesCleartextTraffic: true` in `app.json` (included) — rebuild after adding |
| PC API not reachable | Phone + PC on same Wi‑Fi; `npm run dev` in `shopmatedashboard`; test `http://LAN_IP:3000/api/health` in phone browser |
| Firewall | Allow inbound TCP **3000** on Windows |
| Dashboard STT error | If request reaches server, alert shows server message (e.g. Whisper/OpenAI). “Network failed” = request never reached server |

## Troubleshooting

| Issue | Fix |
|-------|-----|
| App can’t reach API | Wrong IP in `.env`; rebuild APK; check firewall (allow port 3000) |
| Build fails on EAS | Run `npx eas-cli login`; check `app.json` has `extra.eas.projectId` |
| 401 after login | Supabase keys in `app.json` / `.env` must match dashboard |
| Cleartext HTTP blocked | Local `http://` is fine for dev APK; for production HTTPS use a hosted API |

## Quick checklist

- [ ] Dashboard `.env` + `npm run dev`
- [ ] `EXPO_PUBLIC_API_BASE_URL` set to PC LAN IP
- [ ] `npx eas build --platform android --profile preview`
- [ ] Install APK; same Wi‑Fi as PC
