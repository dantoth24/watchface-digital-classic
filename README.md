# Pebble Digital Classic Round

A retro tribute to the iconic 80s digital sport watch, faithfully redrawn for Pebble Round 2 and Pebble Time 2.

![Round](screenshots/screenshot-gabbro-default-1009.png) ![Round Alt](screenshots/screenshot-gabbro-alt-1830.png) ![Time 2](screenshots/screenshot-emery-default-214pm.png)

## Features

- Authentic LCD-style bitmap digits for hours and minutes
- Live seconds display, with optional Power Save mode that hides them and refreshes once per minute for longer battery life
- Day-of-week label (MON–SUN) and date
- 12-hour time with AM/PM indicator, or 24-hour based on the watch's clock format
- Blinking colon and small numerals rendered from the DSEG digital LCD fonts
- Detailed retro dial with classic sport-watch markings — round design on Pebble Round 2, alternate rectangular dial on Pebble Time 2 (toggle between either on either watch in Settings)

## Inspiration

Inspired by classic LCD sport watches, and by [Quartz by Dalpek](https://apps.repebble.com/quartz-by-dalpek_31cfe29ecd814df4b5ca8bb4) — a beautiful retro LCD watchface for Pebble Time 2 that captures the same nostalgic spirit.

## Credits

- Digital LCD typography uses the [DSEG fonts](https://github.com/keshikan/DSEG) (DSEG14 Classic Mini Bold, DSEG7 Classic Mini Bold) by Keshikan (SIL OFL 1.1)
- Inspiration: Dalpek's *Quartz*

## Build

```bash
pebble build
pebble install --emulator gabbro   # or --emulator emery for Pebble Time 2
```

The bundle is produced at `build/pebble-digital-classic-round.pbw`.
