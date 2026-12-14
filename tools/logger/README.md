# co-look logger

> **superseded (2026-11-15).** the unified recorder in `unit/` replaces this
> logger; see `unit/README.md` and `unit/HARDWARE.md`. two corrections to this
> file's wiring plan as built: the buttons landed on **gpio 5 (pin 29)** and
> **gpio 6 (pin 31)**, not gpio 17, and **no buzzer was ever wired**. the
> enclosure is now sealed — `unit/HARDWARE.md` is the wiring record.

the on-bike recorder. runs on the pi as a service, in one of two modes.

**buttonless (now, the shipped default).** the service runs with `--auto`: plugging in the power
brick boots the pi and recording starts by itself; unplugging ends the ride. the ride survives
the power cut because `ride.json` flushes every five seconds and scans stream line by line, so
at most the last few seconds are lost. one ride per power cycle.

**handlebar button (once wired).** remove `--auto` from the service file and the button does
everything:

- hold the button about 2 s: start recording. one beep.
- hold again: stop and finalise the ride folder. two beeps.
- short press while recording: a rider confirmation event. a blip.

## wiring the button and buzzer (when ready)

- button: any normally-open momentary switch between gpio 17 (physical pin 11) and ground
  (physical pin 9, right next to it). no resistor needed; the pi's internal pull-up is used.
- buzzer: an active 3v3 buzzer module on gpio 27 (physical pin 13), vcc to 3v3, gnd to gnd.
  optional; everything works silently without it.

## put it on the pi (over the hotspot wifi)

```
scp tools/logger/colook_logger.py tools/logger/colook-logger.service pi@<pi-ip>:~
ssh pi@<pi-ip>
mkdir -p ~/colook && mv ~/colook_logger.py ~/colook/
pip3 install pyserial gpiozero
sudo mv ~/colook-logger.service /etc/systemd/system/
sudo systemctl enable --now colook-logger
```

check it with `journalctl -u colook-logger -f`, or from any device on the hotspot open
`http://<pi-ip>:8768`: a one-page status showing state, elapsed time, gps fixes, lidar scans
and events, refreshing every two seconds (8767 is the unit's existing sensors dashboard). the service starts at boot, so on the road the pi
needs no laptop; rides collect in `~/colook/rides/`.

first test without the button: `python3 ~/colook/colook_logger.py --once` records immediately
and finalises on ctrl-c. it also runs fine with sensors missing; each absent sensor is logged
and skipped.

## gps: assisted start and the phone as backup

- at every session start the logger sends the module the current utc time (ntp over the
  hotspot) and the last known position, which collapses the cold-start satellite search.
  the first fix ever still wants 10 to 15 minutes of open sky; a cr1220 coin cell in the
  module's holder makes every later start fast.
- for redundancy, record the same ride with any gps app on the phone and export a gpx.
  the import merges it: the unit's fixes win, the phone fills gaps and uncovered ends.

```
npm run import:ride -- <ride-folder> --gpx ~/Downloads/walk.gpx --fetch
```

## pull a ride and import it

```
rsync -av pi@<pi-ip>:~/colook/rides/ride-2026-.../ ~/rides/ride-2026-.../
npm run import:ride -- ~/rides/ride-2026-... --fetch
```

the import finds or fetches a building-footprint plate covering the ride, derives alerts from
the scans offline, and the ride appears at the top of the rides drawer in the app.

## this unit's ports and port-holders

- 8765: the old lidar tcp stream (`lidar-stream.service`)
- 8766: the camera mjpeg stream (`camera-stream.service`)
- 8767: the sensors dashboard (imu and gps live page)
- 8768: this logger's status page

the old services hold the sensors. before or during a recording stop the ones whose sensors the
ride needs; restart them afterwards if you want the live dashboards back:

```
sudo systemctl stop lidar-stream      # required: frees the lidar serial port
sudo systemctl stop camera-stream     # only if you want video in the ride
```

the sensors dashboard holds the gps serial port and the imu; find its service name with
`ss -tlnp | grep 8767` and stop it too for clean gps fixes on a real ride. verified on the
bench 2026-11-09: with lidar-stream stopped the logger recorded about 9 scans per second.

## constants to check (top of colook_logger.py)

- `LIDAR_PORT` /dev/ttyUSB0 at 460800, the c1's raw protocol
- `GPS_PORT` /dev/ttyAMA0 at 9600 (pi 5: serial0 is the debug uart, do not use it)
- `BUTTON_GPIO` 17, `BUZZER_GPIO` 27, both optional; no button means --once mode
- the bno08x imu and the camera are optional and auto-detected
