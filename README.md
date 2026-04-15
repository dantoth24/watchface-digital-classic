# Pebble Digital Classic Round

A retro tribute to the iconic 80s digital sport watch, faithfully redrawn for Pebble Round 2.

![Backlit](screenshots/screenshot-lit.png) ![Idle](screenshots/screenshot-unlit.png)

## Features

- Authentic LCD-style bitmap digits for hours and minutes
- Live seconds display
- Day-of-week label (MON–SUN) and date
- 12-hour time with AM/PM indicator
- Blinking colon
- Detailed retro dial with classic sport-watch markings

## Inspiration

Inspired by classic LCD sport watches, and by [Quartz by Dalpek](https://apps.repebble.com/quartz-by-dalpek_31cfe29ecd814df4b5ca8bb4) — a beautiful retro LCD watchface for Pebble Time 2 that captures the same nostalgic spirit.

## Credits

- Day-of-week label uses the [DSEG14 Classic](https://github.com/keshikan/DSEG) font by Keshikan (SIL OFL 1.1)
- Inspiration: Dalpek's *Quartz*

## Build

```bash
pebble build
pebble install --emulator gabbro
```

The bundle is produced at `build/pebble-digital-classic-round.pbw`.
