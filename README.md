# Rates: VND ⇄ EUR

A tiny installable web app (PWA) for converting quickly between **VND ⇄ EUR** with the latest daily rates. It uses Material 3 styling, is designed mobile first, works offline, and needs no build step.

## Features
- Type in either field: the other one updates immediately.
- The VND field is entered in thousands: type `1250` for 1 250 000 ₫ (the full amount is shown below the field, together with how many bánh mì it buys at 40 000 ₫ each). Decimals work too, e.g. `12,5` = 12 500 ₫.
- Quick-amount chips (10k–1M ₫). On a hardware keyboard you can also type shorthand such as `50k` or `2m`.
- Rates come from [fawazahmed0/currency-api](https://github.com/fawazahmed0/exchange-api), with [open.er-api.com](https://www.exchangerate-api.com/docs/free) as a fallback. Both are free and need no API key.
- The last rates are saved on the device, so the app keeps working offline and warns you when the rates are older than 48 h.
- Light and dark theme follow your system setting.

## Deploy on GitHub Pages
1. Create a GitHub repository and push this folder to the `main` branch.
2. In the repository, go to **Settings → Pages → Build and deployment**, set Source to *Deploy from a branch*, and choose Branch `main`, folder `/ (root)`.
3. The app will be available at `https://<user>.github.io/<repo>/`.

All paths are relative, so the app works from any sub-path.

## Install on your phone
- **Android (Chrome):** open the URL, then tap ⋮ → **Install app** (or **Add to Home screen**).
- **iPhone (Safari):** open the URL, then tap Share → **Add to Home Screen**.

## Local testing
```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Updating
When you change the app's files, bump `CACHE` in `sw.js` (e.g. `rates-shell-v2`) so installed apps drop the old cache. The service worker also revalidates files in the background, so changes show up from the second launch on.
