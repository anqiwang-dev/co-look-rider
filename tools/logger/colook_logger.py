#!/usr/bin/env python3
# co-look ride logger, v0: recording only, no live alerting.
#
# default mode is the handlebar supervisor, meant to run as a systemd service:
#   hold the button ~2 s  -> start recording (one beep)
#   hold again ~2 s       -> stop and finalise (two beeps)
#   short press mid-ride  -> rider confirmation event (blip)
# `python3 colook_logger.py --once` records immediately and finalises on ctrl-c
# (also the fallback when no button is wired).
#
# each session writes one ride folder, per docs/data-contract.md:
#   rides/ride-<stamp>/ride.json    gps track, button and jolt events
#   rides/ride-<stamp>/scans.jsonl  one lidar rotation per line: {"t": s, "p": [[angle_deg, dist_mm, quality], ...]}
#   rides/ride-<stamp>/video.mp4    when a camera is present
# every timestamp is seconds since session start from one monotonic clock.
# pull a folder over wifi afterwards and run: npm run import:ride -- <folder> --fetch
#
# hardware assumptions (adjust the constants):
#   rplidar c1 on /dev/ttyUSB0 at 460800, standard scan command (the raw protocol)
#   gps nmea on /dev/ttyAMA0 at 9600 (pi 5: serial0 is the debug uart; use ttyAMA0)
#   bno08x imu on i2c 0x4b (optional), button on gpio 17, buzzer on gpio 27 (optional), camera (optional)

import json
import math
import os
import signal
import sys
import threading
import time
from datetime import datetime

LIDAR_PORT = "/dev/ttyUSB0"
LIDAR_BAUD = 460800
GPS_PORT = "/dev/ttyAMA0"
GPS_BAUD = 9600
BUTTON_GPIO = 17
BUZZER_GPIO = 27
HOLD_S = 2.0
JOLT_G = 1.4
JOLT_DEBOUNCE_S = 5.0
UNIT = "colook-01"
STATUS_PORT = 8768  # 8765 lidar tcp, 8766 camera mjpeg, 8767 sensors dashboard are taken on this unit
BASE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rides")

alive = True
current = {"session": None}  # the status page reads this


def log(msg):
    print(msg, flush=True)


class Beeper:
    def __init__(self):
        self.buzzer = None
        try:
            from gpiozero import Buzzer

            self.buzzer = Buzzer(BUZZER_GPIO)
        except Exception:
            pass

    def beep(self, n=1, length=0.12):
        if not self.buzzer:
            return
        def run():
            for _ in range(n):
                self.buzzer.on()
                time.sleep(length)
                self.buzzer.off()
                time.sleep(0.1)
        threading.Thread(target=run, daemon=True).start()


class Session:
    """one recording: owns the clock, the sensor threads and the ride folder."""

    def __init__(self):
        self.t0 = time.monotonic()
        self.stamp = datetime.now().astimezone()
        self.ride_id = "r-" + self.stamp.strftime("%Y-%m-%d-%H%M")
        self.folder = os.path.join(BASE_DIR, "ride-" + self.stamp.strftime("%Y-%m-%dT%H-%M-%S"))
        os.makedirs(self.folder, exist_ok=True)
        self.track = []
        self.events = []
        self.running = True
        self.lock = threading.Lock()
        self.camera = None
        self.confirms = 0
        self.scan_count = 0
        self.scans_file = open(os.path.join(self.folder, "scans.jsonl"), "w", buffering=1)
        self.threads = [
            threading.Thread(target=self._gps, daemon=True),
            threading.Thread(target=self._lidar, daemon=True),
            threading.Thread(target=self._imu, daemon=True),
            threading.Thread(target=self._flush, daemon=True),
        ]
        self._camera_start()
        for t in self.threads:
            t.start()
        log(f"recording to {self.folder}")

    def now(self):
        return round(time.monotonic() - self.t0, 2)

    def _ride_json(self, final=False):
        ride = {"id": self.ride_id, "unit": UNIT, "startedAt": self.stamp.isoformat(), "track": self.track, "events": self.events}
        if self.camera:
            ride["video"] = {"file": "video.mp4", "offset": 0.0}
        if not final:
            ride["partial"] = True
        tmp = os.path.join(self.folder, "ride.json.tmp")
        with open(tmp, "w") as f:
            json.dump(ride, f)
        os.replace(tmp, os.path.join(self.folder, "ride.json"))

    def _flush(self):
        # a ride survives a hard power cut: ride.json lands every few seconds, scans stream line-buffered
        while self.running and alive:
            time.sleep(5)
            with self.lock:
                self._ride_json(final=False)

    def confirm(self):
        self.confirms += 1
        with self.lock:
            self.events.append({"id": f"b{self.confirms}", "kind": "confirm", "t": self.now()})
        log(f"confirm at {self.now()} s")

    def _gps_assist(self, ser):
        """tell the module the utc time (ntp over the hotspot) and roughly where it is, so the
        cold-start satellite search collapses from minutes to roughly seconds-to-a-minute."""
        try:
            lat, lon = 42.355, -71.090  # back bay fallback
            fixfile = os.path.join(os.path.dirname(BASE_DIR), "lastfix.json")
            if os.path.exists(fixfile):
                with open(fixfile) as f:
                    j = json.load(f)
                    lat, lon = j["lat"], j["lon"]
            u = time.gmtime()
            body740 = f"PMTK740,{u.tm_year},{u.tm_mon},{u.tm_mday},{u.tm_hour},{u.tm_min},{u.tm_sec}"
            body741 = f"PMTK741,{lat:.4f},{lon:.4f},20,{u.tm_year},{u.tm_mon},{u.tm_mday},{u.tm_hour},{u.tm_min},{u.tm_sec}"
            for body in (body740, body741):
                cs = 0
                for ch in body:
                    cs ^= ord(ch)
                ser.write(f"${body}*{cs:02X}\r\n".encode("ascii"))
            log(f"gps: assist sent (time + last position {lat:.3f},{lon:.3f})")
        except Exception as e:
            log(f"gps: assist skipped ({e})")

    def _gps(self):
        try:
            import serial

            ser = serial.Serial(GPS_PORT, GPS_BAUD, timeout=2)
        except Exception as e:
            log(f"gps: not available ({e})")
            return
        self._gps_assist(ser)
        while self.running and alive:
            try:
                line = ser.readline().decode("ascii", "ignore").strip()
            except Exception:
                continue
            if "RMC" not in line:
                continue
            f = line.split(",")
            if len(f) < 9 or f[2] != "A" or not f[3] or not f[5]:
                continue
            lat = float(f[3][:2]) + float(f[3][2:]) / 60.0
            if f[4] == "S":
                lat = -lat
            lon = float(f[5][:3]) + float(f[5][3:]) / 60.0
            if f[6] == "W":
                lon = -lon
            speed = (float(f[7]) if f[7] else 0.0) * 0.514444  # knots to m/s
            heading = float(f[8]) if f[8] else 0.0
            with self.lock:
                self.track.append({"t": self.now(), "lat": round(lat, 6), "lon": round(lon, 6), "speed": round(speed, 2), "heading": round(heading, 1)})
        ser.close()

    def _lidar(self):
        try:
            import serial

            ser = serial.Serial(LIDAR_PORT, LIDAR_BAUD, timeout=1)
        except Exception as e:
            log(f"lidar: not available ({e})")
            return
        ser.write(b"\xa5\x25")  # stop
        time.sleep(0.1)
        ser.reset_input_buffer()
        ser.write(b"\xa5\x20")  # start standard scan
        desc = ser.read(7)
        if len(desc) < 7:
            log("lidar: no response descriptor; check port and baud")
            return
        rotation = []
        buf = b""
        while self.running and alive:
            buf += ser.read(2048)
            n = (len(buf) // 5) * 5
            chunk, buf = buf[:n], buf[n:]
            for i in range(0, len(chunk), 5):
                b0, b1, b2, b3, b4 = chunk[i : i + 5]
                start_flag = b0 & 0x01
                if start_flag == ((b0 >> 1) & 0x01):  # S and inverted S must differ; resync otherwise
                    continue
                if not (b1 & 0x01):  # check bit
                    continue
                quality = b0 >> 2
                angle = ((b1 >> 1) | (b2 << 7)) / 64.0
                dist = (b3 | (b4 << 8)) / 4.0  # mm
                if start_flag and rotation:
                    self.scans_file.write(json.dumps({"t": self.now(), "p": rotation}, separators=(",", ":")) + "\n")
                    self.scan_count += 1
                    rotation = []
                if dist > 0:
                    rotation.append([round(angle, 1), int(dist), quality])
        ser.write(b"\xa5\x25")
        ser.close()

    def _imu(self):
        try:
            import board
            from adafruit_bno08x import BNO_REPORT_LINEAR_ACCELERATION
            from adafruit_bno08x.i2c import BNO08X_I2C

            imu = BNO08X_I2C(board.I2C(), address=0x4B)
            imu.enable_feature(BNO_REPORT_LINEAR_ACCELERATION)
        except Exception as e:
            log(f"imu: not available ({e}); jolt events off")
            return
        last = -1e9
        n = 0
        while self.running and alive:
            try:
                ax, ay, az = imu.linear_acceleration
            except Exception:
                time.sleep(0.1)
                continue
            g = math.sqrt(ax * ax + ay * ay + az * az) / 9.81
            t = self.now()
            if g >= JOLT_G and t - last >= JOLT_DEBOUNCE_S:
                last = t
                n += 1
                with self.lock:
                    self.events.append({"id": f"j{n}", "kind": "alert", "t": t, "cause": "jolt", "jolt": round(g, 2)})
            time.sleep(0.02)

    def _camera_start(self):
        try:
            from picamera2 import Picamera2
            from picamera2.encoders import H264Encoder

            self.camera = Picamera2()
            self.camera.configure(self.camera.create_video_configuration(main={"size": (1280, 720)}))
            self.camera.start_recording(H264Encoder(bitrate=4_000_000), os.path.join(self.folder, "video.mp4"))
            log("camera: recording")
        except Exception as e:
            log(f"camera: not available ({e}); no video")
            self.camera = None

    def stop(self):
        self.running = False
        time.sleep(0.6)
        if self.camera:
            try:
                self.camera.stop_recording()
                self.camera.close()
            except Exception:
                pass
        self.scans_file.close()
        with self.lock:
            self._ride_json(final=True)
            if self.track:
                # remembered for the next cold start's assist
                with open(os.path.join(os.path.dirname(BASE_DIR), "lastfix.json"), "w") as f:
                    json.dump({"lat": self.track[-1]["lat"], "lon": self.track[-1]["lon"]}, f)
        log(f"wrote {self.folder}/ride.json: {len(self.track)} fixes, {len(self.events)} events")


def status_server():
    """a one-page status at http://<pi>:8767 so a glance at the phone shows the unit is alive."""
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            s = current["session"]
            if s:
                with s.lock:
                    body = (
                        f"state: recording\nride: {s.ride_id}\nt: {s.now()} s\n"
                        f"gps fixes: {len(s.track)}\nlidar scans: {s.scan_count}\nevents: {len(s.events)}\n"
                        f"camera: {'on' if s.camera else 'off'}\nfolder: {s.folder}\n"
                    )
            else:
                body = "state: idle\nhold the button to start recording, or run with --auto to record from boot.\n"
            page = (
                "<!doctype html><html><head><meta charset='utf-8'><meta http-equiv='refresh' content='2'>"
                "<title>colook logger</title></head>"
                "<body style='font-family: Arial, sans-serif; font-size: 13px; padding: 24px'>"
                "<p style='font-weight: 700'>colook logger</p><pre style='font-family: inherit'>" + body + "</pre></body></html>"
            ).encode()
            self.send_response(200)
            self.send_header("content-type", "text/html; charset=utf-8")
            self.send_header("content-length", str(len(page)))
            self.end_headers()
            self.wfile.write(page)

        def log_message(self, *_args):
            pass

    try:
        server = ThreadingHTTPServer(("0.0.0.0", STATUS_PORT), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        log(f"status page on http://0.0.0.0:{STATUS_PORT}")
    except Exception as e:
        log(f"status page: not available ({e})")


def supervisor():
    """runs forever: the button starts and stops sessions, beeps acknowledge."""
    beeper = Beeper()
    state = {"session": None, "held": False}
    try:
        from gpiozero import Button

        btn = Button(BUTTON_GPIO, bounce_time=0.05, hold_time=HOLD_S)
    except Exception as e:
        log(f"button: not available ({e}); falling back to --once")
        once()
        return

    def on_held():
        state["held"] = True
        if state["session"] is None:
            state["session"] = Session()
            current["session"] = state["session"]
            beeper.beep(1)
        else:
            s = state["session"]
            state["session"] = None
            current["session"] = None
            s.stop()
            beeper.beep(2)

    def on_released():
        if state["held"]:
            state["held"] = False
            return
        if state["session"]:
            state["session"].confirm()
            beeper.beep(1, 0.05)

    btn.when_held = on_held
    btn.when_released = on_released
    log(f"ready. hold the button {HOLD_S:.0f} s to start or stop recording; short press mid-ride to confirm.")

    def stop_all(_sig, _frm):
        global alive
        alive = False
        if state["session"]:
            state["session"].stop()
        sys.exit(0)

    signal.signal(signal.SIGINT, stop_all)
    signal.signal(signal.SIGTERM, stop_all)
    while True:
        time.sleep(1)


def once():
    session = Session()
    current["session"] = session

    def stop(_sig, _frm):
        global alive
        alive = False
        current["session"] = None
        session.stop()
        sys.exit(0)

    signal.signal(signal.SIGINT, stop)
    signal.signal(signal.SIGTERM, stop)
    log("recording. ctrl-c to finish.")
    while True:
        time.sleep(2)
        with session.lock:
            log(f"  t={session.now():7.1f}s  fixes={len(session.track)}  events={len(session.events)}")


if __name__ == "__main__":
    os.makedirs(BASE_DIR, exist_ok=True)
    # --auto: record from boot until shutdown or power cut (the buttonless mode for the service)
    # --once: record now, finalise on ctrl-c (bench testing over ssh)
    # no flag: the handlebar-button supervisor
    status_server()
    if "--once" in sys.argv or "--auto" in sys.argv:
        once()
    else:
        supervisor()
