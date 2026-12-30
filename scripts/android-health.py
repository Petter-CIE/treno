#!/usr/bin/env python3
"""Health Connect test on a running emulator (Android 14, google_apis, app already installed): turns the link on,
finishes a workout, checks it in the Health Connect database, deletes it from the log and checks again.
Used by android-test.yml. Screenshots go to smoke/."""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PKG = "no.cie.varde"


def adb(*args, check=False):
    return subprocess.run(["adb", *args], capture_output=True, text=True, check=check, timeout=90).stdout


def shell(cmd):
    return adb("shell", cmd)


def shot(name):
    with open(f"smoke/{name}.png", "wb") as f:
        subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=f, timeout=60)


def nodes():
    shell("rm -f /sdcard/h.xml; uiautomator dump /sdcard/h.xml")
    xml = shell("cat /sdcard/h.xml")
    if "<hierarchy" not in xml:
        return []
    return list(ET.fromstring(xml[xml.index("<?xml") if "<?xml" in xml else 0:]).iter("node"))


def center(n):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds")))
    return (x1 + x2) // 2, (y1 + y2) // 2


def find(*texts, cls=None):
    """First node whose text or description matches one of the regular expressions, in the order given."""
    ns = nodes()
    for t in texts:
        for n in ns:
            if cls and cls not in n.get("class", ""):
                continue
            if re.fullmatch(t, n.get("text", ""), re.I) or re.fullmatch(t, n.get("content-desc", ""), re.I):
                return n
    return None


def scroll_down():
    shell(f"input swipe {W // 2} {int(H * 0.65)} {W // 2} {int(H * 0.4)} 500")
    time.sleep(1)


def tap(*texts, tries=6, scroll=False):
    last = None
    for _ in range(tries):
        n = find(*texts)
        # with scroll the node may still be under the tab bar: scroll on, unless the page is at its end
        if n is not None and (not scroll or center(n)[1] < H * 0.78 or center(n) == last):
            x, y = center(n)
            shell(f"input tap {x} {y}")
            time.sleep(2)
            return True
        last = n is not None and center(n)
        if scroll:
            scroll_down()
        time.sleep(1)
    return False


def need(ok, what):
    if ok:
        print("ok:", what, flush=True)
        return
    shot("health-failed")
    print("FAILED:", what, "| on screen:", [n.get("text") or n.get("content-desc") for n in nodes() if n.get("text") or n.get("content-desc")])
    with open("smoke/health-logcat.txt", "w") as f:
        f.write(adb("logcat", "-d"))
    print(adb("logcat", "-d", "-t", "60", "ReactNativeJS:V", "AndroidRuntime:E", "HealthConnect:V", "*:S"))
    sys.exit(1)


def open_link(path):
    shell(f"am start -W -a android.intent.action.VIEW -d varde://{path} {PKG}")
    time.sleep(4)


def rows(sql):
    # the newest rows may still be in the write-ahead log; sqlite3 reads it from the same folder
    return [r for r in shell(f"sqlite3 {DB} '{sql}' 2>&1").strip().splitlines() if r]


adb("root")
time.sleep(4)
adb("wait-for-device")
W, H = map(int, re.findall(r"(\d+)x(\d+)", shell("wm size"))[-1])

open_link("settings")
LABEL = "Save workouts to Health Connect"
label = None
for _ in range(12):
    label = find(LABEL)
    if label is not None and center(label)[1] < H * 0.78:
        break
    scroll_down()
need(label is not None, "switch is in Settings")
y = center(label)[1]
sw = min((n for n in nodes() if "Switch" in n.get("class", "")), key=lambda n: abs(center(n)[1] - y), default=None)
need(sw is not None, "switch found")
shell("input tap %d %d" % center(sw))
time.sleep(5)
tap("Get started", tries=1)
shot("health-permission")
need(tap("Allow all"), "Health Connect asks for the permission")
need(tap("Allow"), "permission allowed")
shot("health-connected")
need(find("New workouts will be saved to Health Connect.*") is not None, "app confirms")
tap("OK")

open_link("custom")
need(tap("Start", "Start workout"), "own workout started")
time.sleep(8)
if not tap("End workout\\?", tries=2):
    # the running clock can keep uiautomator from reading the screen: the cross is top left
    d = int(re.findall(r"\d+", shell("wm density"))[-1]) / 160
    shell(f"input tap {int(30 * d)} {int(46 * d)}")
    time.sleep(2)
need(tap("End and save"), "workout ended")
need(tap("Save to log", scroll=True, tries=10), "workout saved to the log")
time.sleep(4)

# created on first use, and the folder differs between Android versions
DB = shell("find /data/system_ce /data/misc_ce /data/data -name healthconnect.db 2>/dev/null").split("\n")[0].strip()
print("database:", DB)
tables = [t for t in rows("select name from sqlite_master") if "exercise" in t or "rror" in t]
print("tables:", tables)
need("exercise_session_record_table" in tables, "Health Connect database is readable")
SELECT = "select title, exercise_type, (end_time-start_time)/1000 from exercise_session_record_table"
got = rows(SELECT)
print("in Health Connect:", got)
need(len(got) == 1, "exactly one workout in Health Connect")

open_link("log")
shot("health-log")
title = got[0].split("|")[0]
need(tap(re.escape(title), scroll=True), "workout is in the log")
need(tap("Delete"), "deleted from the log")
time.sleep(4)
need(rows(SELECT) == [], "deleted from Health Connect too")
print("Health Connect test passed")
