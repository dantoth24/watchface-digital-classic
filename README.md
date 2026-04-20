# Pebble Digital Classic

A retro tribute to the iconic 80s digital sport watch, faithfully redrawn for **Pebble Round 2** and **Pebble Time 2**.

| Round 2 | Round 2 (alt dial, MM-DD, 24h) | Round 2 (Power Save, no battery) |
| --- | --- | --- |
| ![](screenshots/feature-gabbro-hero-1009.png) | ![](screenshots/feature-gabbro-alt-mmdd-24h.png) | ![](screenshots/feature-gabbro-ps-ddmm-nobatt.png) |

| Time 2 (default) | Time 2 (main dial, MM-DD, 24h) | Time 2 (Power Save, no battery) |
| --- | --- | --- |
| ![](screenshots/feature-emery-hero-808.png) | ![](screenshots/feature-emery-main-mmdd-24h.png) | ![](screenshots/feature-emery-ps-ddmm-nobatt.png) |

## Features

- Authentic LCD-style bitmap digits for hours and minutes
- Live seconds display, with optional **Power Save** mode that hides them and refreshes once per minute for longer battery life
- **Battery level indicator** with animated charging display — solid bars show the current charge while the unfilled portion cycles from the current level up to full and back. Works even in Power Save.
- Day-of-week label (MON–SUN) and date with three format options (**DD**, **MM-DD**, **DD-MM**)
- 12-hour time with AM/PM indicator, or 24-hour based on the watch's clock format
- Blinking colon and small numerals rendered from the DSEG digital LCD fonts
- Detailed retro dial with classic sport-watch markings — round design on Pebble Round 2, alternate rectangular dial on Pebble Time 2 (toggle between either on either watch in Settings)

## Inspiration

Inspired by classic LCD sport watches, and by [Quartz by Dalpek](https://apps.repebble.com/quartz-by-dalpek_31cfe29ecd814df4b5ca8bb4) — a beautiful retro LCD watchface for Pebble Time 2 that captures the same nostalgic spirit.

## Credits

- Digital LCD typography uses the [DSEG fonts](https://github.com/keshikan/DSEG) (DSEG14 Classic Mini Bold, DSEG7 Classic Mini Bold) by Keshikan (SIL OFL 1.1)
- Inspiration: Dalpek's *Quartz*

## Build

Requires the [Pebble SDK](https://developer.repebble.com/) and `npm install` for the phone-side dependencies.

```bash
npm install
pebble build
pebble install --emulator gabbro   # Pebble Round 2
pebble install --emulator emery    # Pebble Time 2
```

The bundle is produced at `build/pebble-digital-classic-round.pbw`.

## Development

`scripts/dev.sh` wraps the build / install / set-time / screenshot loop:

```bash
./scripts/dev.sh                         # rebuild + screenshot
./scripts/dev.sh --time 10:09:47         # set emulator time, screenshot
./scripts/dev.sh --clean --time 23:59:58 # clean build (needed after font regex changes)
./scripts/dev.sh --open                  # also open the screenshot
```

`DEBUG_TIME` near the top of [src/embeddedjs/main.js](src/embeddedjs/main.js) lets you pin the displayed clock to a specific moment for stable layout screenshots.
