# Deep-Kiran Android and iPhone

The web console is now installable as a phone app. Same login, billing, payments, and receipts.

## Fastest: install from the browser (PWA)

1. Deploy the web app on HTTPS (cPanel Node.js App, startup `server/index.js`).
2. On Android Chrome: Open site -> menu -> Install app / Add to Home screen.
3. On iPhone Safari: Share -> Add to Home screen.
4. Resident and tenant get a bottom bar: Home, Bills, Pay, Help, Me.

Login as `resident@deepkiran.in` / `Home@123` to try the phone layout.

## Store apps (Capacitor)

Requires Android Studio (Play) and a Mac + Xcode (App Store).

```bash
npm install
npm run build
```

### Android

```bash
npx cap add android
npx cap sync android
npx cap open android
```

In Android Studio: Build -> Generate Signed Bundle / APK.

App id: `in.deepkiran.society`

### iPhone

```bash
npx cap add ios
npx cap sync ios
npx cap open ios
```

Needs an Apple Developer account ($99/year) and a Mac.

## Point the phone app at your live API

Local Vite already proxies `/api` to the Node server. A store build is a static shell, so set the live origin before `npm run build`:

```bash
export VITE_API_BASE=https://your-domain.com
npm run build
npx cap sync
```

Replace `https://your-domain.com` with the purchased domain that serves this Node app.

## Phone pay

On UPI / Net Banking, residents can tap **Pay in UPI app**. That opens GPay / PhonePe / Paytm with the society UPI QR payload.

## What this does not include yet

- Push notifications (FCM / APNs)
- Play Console / App Store listing and review
- Camera capture of cash slips (file picker already works)
