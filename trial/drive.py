"""Films scenes of the app in an Android emulator: taps by what a screen reader would say, swipes, checks, screenshots."""
import json, os, re, subprocess, sys, time
import xml.etree.ElementTree as ET
from urllib.parse import quote

scenes, apks, out = json.load(open(sys.argv[1], encoding="utf8")), sys.argv[2], sys.argv[3]
scenes = [s for s in scenes if s["part"] == sys.argv[4]]
APP = "io.github.pdotwalt.studiumautopilot"
os.makedirs(out, exist_ok=True)
failed = []


def adb(*a, timeout=60):
    try:
        return subprocess.run(["adb", *a], capture_output=True, text=True, encoding="utf8", errors="replace", timeout=timeout).stdout
    except subprocess.TimeoutExpired:
        print("slow:", *a[:4])
        return ""


def plain(t):
    return " ".join(t.replace("\u00ad", "").replace("\u2060", "").replace("\u00a0", " ").split())


def nodes():
    for _ in range(6):
        adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
        raw = adb("exec-out", "cat", "/sdcard/ui.xml")
        try:
            root = ET.fromstring(raw[raw.index("<?xml"):])
        except (ValueError, ET.ParseError):
            time.sleep(1)
            continue
        found = []
        for n in root.iter("node"):
            said = plain(n.get("content-desc") or "") or plain(n.get("text") or "")
            box = [int(v) for v in re.findall(r"\d+", n.get("bounds", ""))]
            if said and len(box) == 4 and box[2] > box[0] and box[3] > box[1]:
                found.append((said, box, n.get("clickable") == "true"))
        return found
    return []


def find(label, wait=25):
    until = time.time() + wait
    while True:
        all_ = nodes()
        for test in (lambda s: s == label, lambda s: s.startswith(label), lambda s: label in s):
            hits = [n for n in all_ if test(n[0])]
            if hits:
                return sorted(hits, key=lambda n: not n[2])[0]
        if time.time() > until:
            return None
        time.sleep(1)


def size():
    found = re.findall(r"(\d+)x(\d+)", adb("shell", "wm", "size"))
    if not found:
        print("the emulator is gone"); sys.exit(2)
    return [int(v) for v in found[-1]]


def shot(name):
    with open(f"{out}/{name}.png", "wb") as f:
        try:
            f.write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=60).stdout)
        except subprocess.TimeoutExpired:
            print("slow: screencap")


def step(s, name):
    op, _, arg = s.partition(":")
    w, h = size()
    if op in ("tap", "expect"):
        hit = find(plain(arg))
        if not hit:
            return f"not found: {arg}"
        if op == "tap":
            (x1, y1, x2, y2) = hit[1]
            adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))
    elif op == "gone":
        if find(plain(arg), 1):
            return f"still there: {arg}"
    elif op == "swipe":
        how, y = arg.split("@")
        y = int(h * float(y))
        # A tablet's day stands in the right quarter and turns by itself.
        far = 0.66 if w > h else 0.9
        a, b, ms = {"left": (far, 0.08, 450), "right": (0.08, far, 450), "half": (0.6, 0.42, 900)}[how]
        adb("shell", "input", "swipe", str(int(w * a)), str(y), str(int(w * b)), str(y), str(ms))
    elif op == "scroll":
        a, b = (0.75, 0.3) if arg == "down" else (0.3, 0.75)
        adb("shell", "input", "swipe", str(w // 2), str(int(h * a)), str(w // 2), str(int(h * b)), "500")
    elif op == "back":
        adb("shell", "input", "keyevent", "4")
    elif op == "shot":
        time.sleep(0.6)
        shot(f"{name}-{arg}")
    elif op == "wait":
        time.sleep(float(arg))
    else:
        return f"unknown step {s}"
    time.sleep(1.1)
    return None


def shape(device):
    if device == "tablet":
        adb("shell", "wm", "size", "1600x1000"); adb("shell", "wm", "density", "200")
    else:
        adb("shell", "wm", "size", "720x1600"); adb("shell", "wm", "density", "280")
    time.sleep(3)


adb("wait-for-device")
time.sleep(40)  # what Android does after its first start
adb("shell", "settings", "put", "secure", "immersive_mode_confirmations", "confirmed")
adb("shell", "settings", "put", "global", "sysui_demo_allowed", "1")
adb("shell", "cmd", "locale", "set-app-locales", APP, "--locales", "de-DE")
# How much memory the app and the device have left, from the first second: a frozen device can't be asked afterwards.
watch = "while true; do date +%T; dumpsys meminfo " + APP + " | grep -E 'TOTAL PSS|Graphics:|Native Heap:|Java Heap:'; grep -E 'MemAvailable|MemTotal' /proc/meminfo; sleep 2; done"
subprocess.Popen(["adb", "shell", watch], stdout=open(f"{out}/memory.txt", "w"), stderr=subprocess.STDOUT)
subprocess.Popen(["adb", "logcat", "-v", "time"], stdout=open(f"{out}/device.txt", "w"), stderr=subprocess.STDOUT)
for part in sorted({s["part"] for s in scenes}):
    adb("uninstall", APP)
    print(f"== part {part}:", adb("install", "-g", f"{apks}/{part}.apk", timeout=300).strip())
    first = True
    for scene in [s for s in scenes if s["part"] == part]:
        name = f"{part}-{scene['device']}-{scene['name']}"
        shape(scene["device"])
        adb("shell", "am", "force-stop", APP)
        adb("logcat", "-c")
        url = f"studiumautopilot://sa-debug?demo=1&route={quote(scene.get('route', '/termine'), safe='')}" + (f"&date={scene['date']}" if scene.get("date") else "")
        for again in range(3):  # the first start of a fresh install can lose its link
            adb("shell", f"am start -W -a android.intent.action.VIEW -d '{url}'", timeout=120)
            if find(scene.get("ready", "Neuer Termin"), 75):
                break
        else:
            failed.append(f"{name}: the page never came"); shot(f"{name}-kommt-nicht")
            open(f"{out}/{name}.logcat.txt", "w").write(adb("logcat", "-d", "-t", "1500")); continue
        if first:
            time.sleep(25)  # the demo's first refresh
            first = False
        film = subprocess.Popen(["adb", "shell", "screenrecord", "--bit-rate", "6000000", "--time-limit", "170", "/sdcard/film.mp4"])
        time.sleep(1.5)
        problem = None
        for s in scene["steps"]:
            problem = step(s, name)
            if problem:
                break
        adb("shell", "pkill", "-INT", "screenrecord"); film.wait(timeout=30); time.sleep(1)
        adb("pull", "/sdcard/film.mp4", f"{out}/{name}.mp4", timeout=120)
        log = adb("logcat", "-d")
        crash = [l for l in log.splitlines() if "FATAL EXCEPTION" in l or ("ReactNativeJS" in l and " E " in l)]
        running = adb("shell", "pidof", APP).strip()
        if problem or crash or not running:
            shot(f"{name}-fehler")
            open(f"{out}/{name}.logcat.txt", "w").write(log[-200000:])
            open(f"{out}/{name}.seen.txt", "w").write("\n".join(f"{n[1]} {n[0]}" for n in nodes()))
            failed.append(f"{name}: {problem or ''} {' | '.join(crash[:3])} {'' if running else 'not running'}".strip())
        print("ok    " if not (problem or crash or not running) else "FAILED", name, problem or "", *crash[:2])
print("\n".join(failed) or "all scenes ok")
open(f"{out}/result.txt", "w").write("\n".join(failed) or "all scenes ok")
sys.exit(1 if failed else 0)
