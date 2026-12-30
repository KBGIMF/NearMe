# NearMe · 随手去

**Turn shared text and screenshots into a personal map. Rediscover places you wanted to visit, right where you are.**

[Try the live demo](https://kbgimf.github.io/NearMe/) · [Android build](docs/android.md) · [中文使用指南](README.zh-CN.md) · [Setup & privacy](docs/setup.md) · [Report a bug](https://github.com/KBGIMF/NearMe/issues)

<p align="center"><img width="300" src="docs/weekend.gif" alt="Twenty seconds in NearMe: a two-place screenshot, branch confirmation, nearby bookmarks and a visit stamp"></p>

On Friday, a friend recommends the window seat at a café. On Saturday, the café is a short distance away. Tap its pin and see the original note, even if you forgot the name.

NearMe is a mobile-first PWA with a Simplified Chinese interface. It opens in a fictional Hangzhou neighborhood with 12 sample places, three simulated locations and a reset button. No account, map key or location permission is required for this tour.

Plan up to four stops with a time budget and estimated stay per place. Save dated notes and compressed photos in a local journal. The optional Android host accepts shared text, links and up to six screenshots, using the same UI and offline OCR. The public demo uses fictional data. Use a dedicated origin or the local Android build for private collections.

## Run locally

Use Node.js 22.15 or newer and npm.

```sh
git clone https://github.com/KBGIMF/NearMe.git
cd NearMe
npm ci
npm run dev
```

Open the local address printed by Vite. Select **＋ → 截图 → 试试双店攻略截图 → 识别截图** to run real Chinese OCR on the included sample. The two matches can be reviewed separately.

| Feature | Demo | Personal |
| --- | --- | --- |
| Chinese OCR, notes and JSON backups | Isolated sample space | Browser storage |
| Map | Original schematic with fictional pins | Relative view for your own coordinates, optional AMap |
| Nearby | Simulated position | One-time GPS or manual center in the same coordinate system |
| Navigation | Disabled | External AMap link for confirmed destinations |

## Save and find

- Narrow the list by custom tags such as a rainy day or a weekend. Tap **帮我选** to pick an unvisited place within the current filters.
- Process up to six screenshots sequentially. Review the results and save the batch as pending, even if one image fails.
- Already at the venue? Request a single GPS fix and confirm the location without a map key. The app rejects fixes with reported uncertainty above 100 m.
- Paste share text from Xiaohongshu, Douyin or WeChat. A bare link can stay pending until you add text or a screenshot.
- Review names, city, notes and branches. Merge repeated saves while keeping the sources.
- Filter by category or straight-line distance, drag the map, then select a new center. Mark visits manually.
- Use the top mode button to switch to **我的地图**. With no map keys, enter verified coordinates you have the right to use or keep text in **待确认**.

## Local data and deployment

Screenshots are processed in a local Web Worker. The initial OCR download is roughly 6 MB. Full images are discarded. Notes and coordinates in exported JSON are readable. Keep a private backup before clearing browser storage or switching browser origins.

Run `npm run build`, then serve `dist/` over HTTPS or preview on localhost with `npm run preview`. The production app caches its shell, the sample city and OCR assets used on this device. It does not cache online map tiles.

The optional Fastify gateway takes city and place queries. Check provider terms before enabling online use. Storing and exporting AMap results are separate opt-ins, disabled by default. Real service availability, credentials, device positioning and licensing depend on the deployment. See [configuration](docs/setup.md) and [verification notes](docs/testing.md).

## Contribute

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Apache-2.0](LICENSE)

Planned improvements include more Chinese OCR fixtures, accessibility checks on physical phones and additional map providers.
