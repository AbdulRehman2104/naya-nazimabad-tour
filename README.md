# Naya Nazimabad IT Park: 360° virtual tour

Virtual tour of the Saylani IT Naya Nazimabad IT Park in Karachi: outside (day and night), ground floor and 1st floor, 48 places in 360°.

## Folders

| Path | What it is |
| --- | --- |
| `src/` | The tour itself: photos, texts, arrows, design |
| `src/js/tour-data.js` | Floors, places, arrows and info points. Usually the only file to edit |
| `src/js/building.js` | The 3D building of the home screen |
| `photos.json` | Which camera photo belongs to which place |
| `retouch/` | Small pieces laid over a camera photo (a person removed), named place-X-Y.png |
| `docs/` | The website, made from `src/`. Do not edit by hand |

## Day / Night switch

- Home screen: turns the 3D building from evening to daylight. Outside places: changes the photo and keeps the direction.
- In `src/js/tour-data.js` a day place names its night photo with `night: "o-plaza-night"`. A place without a night photo of its own names the nearest one with `nightNear`.
- The switch is hidden on places that have neither.
- The Saylani Welfare logo on the 3D building is `src/img/sign-saylani.png`.

## Changing something

1. Edit the files in `src/`, then run `node check-tour.mjs`. It finds broken arrows and missing photos.
2. New or changed photos: add them to `photos.json`, run `python make-photos.py`, then `python make-phone.py` (the light photos for phones).
3. Website: run `node build-web.mjs`. It makes `docs/`.
4. Kiosk: run `node build.mjs`. It makes `Naya-Nazimabad-Tour.html`, the whole tour in one file that works without internet.
