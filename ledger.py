import base64
import ctypes
from ctypes import wintypes
import hashlib
import io
import json
import os
from pathlib import Path
import re
import sqlite3
import struct
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import winreg
from pages import PAGES, identify, init_pages, page_index, store_page

ROOT = Path(__file__).resolve().parent
PORT = 18740
URL = f"http://127.0.0.1:{PORT}"
DB = ROOT / "observations.sqlite3"
with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as key:
    SAVES = Path(os.path.expandvars(winreg.QueryValueEx(key, "Personal")[0])) / "My Games" / "Sid Meier's Pirates!"
GOODS = ["Food", "Luxuries", "Goods", "Spice", "Sugar", "Cannon"]
STATE = {"save": None, "live": None, "screen": "Waiting for the merchant screen", "save_note": ""}
LOCK = threading.Lock()


def update(**fields):
    with LOCK:
        STATE.update(fields)


def port_intelligence(data, cities, names):
    log = cities + 128 * (32 + 148)
    world = log + 1000 * 28 + 4
    quests = world + 30 * 32
    factions = ("Spanish", "English", "French", "Dutch")
    leads = []

    def add(city, source, title, stamp=None):
        if 0 <= city < len(names) and names[city]:
            xy = struct.unpack_from("<II", data, cities + 32 * city)
            if any(xy):
                leads.append(dict(place=names[city], xy=xy, source=source, title=title, stamp=stamp))

    purposes = {1: "Diplomatic ultimatum", 2: "Peace envoy", 3: "Immigrant transport",
                4: "Medicine shipment", 5: "New governor in transit", 6: "Pirate raiders",
                7: "Invasion force", 8: "Sugar plants in transit", 9: "War canoes",
                10: "Troop transport", 11: "Amnesty envoy", 12: "Treasure ship",
                13: "Military payroll", 14: "Grain shipment", 15: "New warship"}
    for i in range(64):
        kind, city, _, _, _, purpose = struct.unpack_from("<6i", data, quests + i * 32)
        if kind == 30:
            add(city, "Mission record", "Wanted criminal")
        elif kind in (10, 12, 13, 14) and purpose in purposes:
            add(city, "World activity", purposes[purpose])

    # Read the fixed log slots by event type and order reports by game time.
    reports = {5: "Governor sailing here", 6: "Pirate attack reported", 15: "Pirate hunter departure",
               64: "Treasure fleet reported en route"}
    for i in range(1000):
        offset = log + i * 28
        event, subject = data[offset], data[offset + 4]
        detail, _, stamp = struct.unpack_from("<3I", data, offset + 8)
        if event in reports:
            add(subject, "Captain’s Log", reports[event], stamp)
        elif event == 66 and subject < len(factions):
            add(detail, "Captain’s Log", factions[subject] + " smuggler reported en route", stamp)
        elif event == 68:
            villain = {40: "Colonel Mendoza", 41: "Baron Raymondo", 42: "Marquis Montalban"}.get(detail)
            add(subject, "Captain’s Log", (villain or "Villain") + " sighted", stamp)
        elif event in (39, 69):
            add(detail, "Captain’s Log", "Criminal captured" if event == 39 else "Wanted criminal reported", stamp)
    relations = []
    for first in range(4):
        for second in range(first + 1, 4):
            state = struct.unpack_from("<I", data, world + (16 + first) * 32 + (second - 1) * 4)[0]
            if state == 1 or state & 255 == 255:
                relations.append(dict(nations=[first, second], state="war" if state == 1 else "peace"))
    now = struct.unpack_from("<I", data, world + 23 * 32 + 28)[0]
    return dict(leads=leads, ticks=now, relations=relations)


def decode(data):
    def integer(pos):
        return struct.unpack_from("<I", data, pos)[0]
    def string(pos):
        length = integer(pos)
        if length > 1024 or pos + 4 + length > len(data):
            raise ValueError("Invalid save string")
        return data[pos + 4:pos + 4 + length].decode("cp1252", "replace"), pos + 4 + length
    header, pos = string(0)
    if "|" not in header:
        raise ValueError("Unrecognized save header")
    last_port = integer(pos + 16)
    position = list(struct.unpack_from("<II", data, pos))
    pos += 20
    names = []
    for _ in range(128):
        name, pos = string(pos)
        names.append(name)
        pos += 8
    # The stock Steam format has fixed-size player, ship and fleet records after the names.
    cities = pos + 285924
    info = cities + 128 * 32
    if len(data) < info + 128 * 148:
        raise ValueError("Incomplete city table")
    ports = []
    for i, name in enumerate(names):
        city = cities + i * 32
        market = info + i * 148 + 36
        prices = list(struct.unpack_from("<6h", data, market + 34))
        if not name or data[city + 11] & 128 or not any(prices):
            continue
        if min(prices) < 0:
            raise ValueError("Invalid price table")
        gold, _, food, lux, goods, spice, sugar = struct.unpack_from("<7I", data, market)
        stock = [min(food, 99), min(lux // 2, 49), min(goods, 99), min(spice // 2, 49), min(sugar, 99), None]
        ports.append(dict(id=i, name=name, prices=prices, stock=stock, gold=gold // 3,
                          xy=list(struct.unpack_from("<II", data, city)), nation=data[city + 12],
                          population=data[city + 13] * 200, soldiers=data[city + 14] * 20))
    if not ports:
        raise ValueError("No priced ports found")
    captain = dict(crew=integer(pos + 76), gold=integer(pos + 80),
                   cargo=list(struct.unpack_from("<6I", data, pos + 84)), ships=integer(pos + 108),
                   wealth=integer(pos + 176), relatives=struct.unpack_from("<H", data, pos + 184)[0],
                   cities=struct.unpack_from("<H", data, pos + 186)[0])
    rivals = [header.split("|")[0], "Henry Morgan", "Blackbeard", "Captain Kidd", "Jean Lafitte",
              "Stede Bonnet", "L'Olonnais", "Roc Brasiliano", "Bart Roberts", "Jack Rackham"]
    leaderboard = []
    for i, name in enumerate(rivals):
        entry = pos + 885836 + 28 * i
        rank, ships, towns, promotions, treasures, items = struct.unpack_from("<6H", data, entry + 16)
        leaderboard.append(dict(name=name, rank=rank, gold=integer(entry), ships=ships,
                                towns=towns, promotions=promotions, treasures=treasures, items=items))
    valid_ranks = sorted(row["rank"] for row in leaderboard) == list(range(1,11))
    return dict(header=header, current=names[last_port] if last_port < len(names) else "", ports=ports,
                captain=captain, xy=position, intel=port_intelligence(data, cities, names),
                leaderboard=sorted(leaderboard, key=lambda row: row["rank"]) if valid_ranks else [])


def remember(source, record):
    with sqlite3.connect(DB, timeout=5) as con:
        con.execute("INSERT INTO observations VALUES (?,?,?)", (time.time(), source, json.dumps(record)))


def watch_saves():
    previous = None
    while True:
        try:
            choices = [(p.stat().st_mtime_ns, p) for p in SAVES.glob("*.pirates_savegame")]
            if choices:
                stamp, path = max(choices)
                if (stamp, path) != previous:
                    data = path.read_bytes()
                    record = decode(data)
                    if stamp != path.stat().st_mtime_ns:
                        continue
                    record.update(file=path.name, time=stamp / 1e9)
                    remember("save", record)
                    update(save=record, save_note="")
                    previous = stamp, path
            else:
                update(save_note="Waiting for a game save")
        except (OSError, ValueError, struct.error, sqlite3.Error):
            update(save_note="Waiting for a complete, supported save")
        time.sleep(2)


def game_area():
    user = ctypes.windll.user32
    user.GetForegroundWindow.restype = wintypes.HWND
    hwnd = user.GetForegroundWindow()
    title = ctypes.create_unicode_buffer(256)
    user.GetWindowTextW(hwnd, title, len(title))
    if not re.fullmatch(r"Sid Meier.{0,8}Pirates!", title.value.strip(), re.I):
        return None
    rect = wintypes.RECT()
    origin = wintypes.POINT()
    if not user.GetClientRect(hwnd, ctypes.byref(rect)) or not user.ClientToScreen(hwnd, ctypes.byref(origin)):
        return None
    if not rect.bottom or abs(rect.right / rect.bottom - 16 / 9) > .015:
        return None
    return hwnd, (origin.x, origin.y, origin.x + rect.right, origin.y + rect.bottom)


def capture_window(hwnd, area):
    from PIL import ImageGrab
    frame = ImageGrab.grab(window=hwnd)
    x, y, right, bottom = area
    size = (right - x, bottom - y)
    if frame.size == size:
        return frame
    outer = wintypes.RECT()
    if not ctypes.windll.user32.GetWindowRect(hwnd, ctypes.byref(outer)):
        return None
    if frame.size == (outer.right - outer.left, outer.bottom - outer.top):
        return frame.crop((x - outer.left, y - outer.top, right - outer.left, bottom - outer.top))
    return None


def unobscured(hwnd, bounds):
    """Permit a desktop fallback only when the game area has no visible window above it."""
    user = ctypes.windll.user32
    user.GetWindow.restype = wintypes.HWND
    user.GetWindow.argtypes = (wintypes.HWND, wintypes.UINT)
    x, y, right, bottom = bounds
    seen = {hwnd}
    while True:
        hwnd = user.GetWindow(hwnd, 3)  # GW_HWNDPREV in desktop z-order
        if not hwnd:
            return True
        if hwnd in seen:
            return False
        seen.add(hwnd)
        rect = wintypes.RECT()
        if (user.IsWindowVisible(hwnd) and not user.IsIconic(hwnd) and user.GetWindowRect(hwnd, ctypes.byref(rect))
                and rect.left < right and rect.right > x and rect.top < bottom and rect.bottom > y):
            cloaked = wintypes.DWORD()
            result = ctypes.windll.dwmapi.DwmGetWindowAttribute(hwnd, 14, ctypes.byref(cloaked), ctypes.sizeof(cloaked))
            if result or not cloaked.value:
                return False


def trade_sheet(image):
    from PIL import Image, ImageChops, ImageOps
    width, height = image.size
    fields = [(.49, .595, .137)]
    for y in (.21, .28, .352, .423, .494, .565):
        fields.extend([(.333, .421, y), (.492, .587, y)])
    fields.append((.47, .635, .657))
    sheet = Image.new("RGB", (620, len(fields) * 72), "white")
    for i, (left, right, y) in enumerate(fields):
        box = tuple(round(v) for v in (left*width, (y-.018)*height, right*width, (y+.021)*height))
        r, g, b = image.crop(box).convert("RGB").split()
        # White lettering over the trade screen's colored artwork.
        white = ImageChops.darker(ImageChops.darker(r,g),b)
        glyphs = ImageOps.invert(white.point(lambda p: min(255,max(0,(p-155)*4))))
        glyphs.thumbnail((600,58))
        sheet.paste(glyphs, (10, i*72+8))
    return sheet


def parse_screen(words):
    if not isinstance(words, list):
        return None
    lines = [""] * 14
    for word in words:
        i = int(word["y"] // 72)
        if 0 <= i < len(lines):
            lines[i] += " " + word["text"]
    values = []
    for i, line in enumerate(lines):
        line = re.sub(r"\b[oO](?=\s+(?:gold|tons?|guns?)\b)", "0", line)
        unit = "gold" if i == 0 or i % 2 == 1 and i < 13 else ("guns?" if i == 12 else "tons?")
        match = re.search(r"(?<!\d)(\d{1,7})\s*(?:" + unit + r")\b", line, re.I)
        if not match:
            return None
        values.append(int(match[1]))
    stock = values[2:13:2]
    if sum(stock[:5]) != values[-1] or max(stock[:5]) > 99:
        return None
    return dict(gold=values[0], prices=values[1:12:2], stock=stock)


def watch_screen():
    from PIL import ImageGrab
    ctypes.windll.user32.SetProcessDPIAware()
    helper = None
    last = None
    previous_page = None
    try:
        while True:
            time.sleep(3)
            try:
                area = game_area()
                if not area:
                    previous_page = None
                    update(screen="Waiting for the 16:9 game window in the foreground")
                    continue
                hwnd, bounds = area
                frame = capture_window(hwnd, bounds)
                if game_area() != area:
                    continue
                page = identify(frame) if frame is not None else None
                desktop = None
                if not page:
                    clear = unobscured(hwnd, bounds)
                    desktop = ImageGrab.grab(bbox=bounds, all_screens=True)
                    if game_area() != area:
                        continue
                    if clear and unobscured(hwnd, bounds):
                        page = identify(desktop)
                        if page:
                            frame = desktop
                if page:
                    signature = page, hashlib.blake2s(frame.tobytes(), digest_size=12).digest()
                    if signature != previous_page:
                        store_page(DB, page, frame)
                    previous_page = signature
                    update(screen="Viewing " + PAGES[page])
                    continue
                previous_page = None
                sheet = trade_sheet(desktop)
                if helper is None or helper.poll() is not None:
                    helper = subprocess.Popen([str(ROOT/"ScreenReader.exe")],
                                              stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                              text=True, creationflags=subprocess.CREATE_NO_WINDOW)
                buf = io.BytesIO()
                sheet.save(buf, format="PNG")
                helper.stdin.write(base64.b64encode(buf.getvalue()).decode() + "\n")
                helper.stdin.flush()
                reply = helper.stdout.readline()
                if not reply:
                    update(screen="Windows screen reader unavailable")
                    time.sleep(8)
                    continue
                record = parse_screen(json.loads(reply))
                if not record:
                    update(screen="No complete merchant quote recognized")
                    continue
                with LOCK:
                    saved = STATE["save"]
                matches = [p["name"] for p in saved["ports"] if p["prices"] == record["prices"]] if saved else []
                record["match"] = matches[0] if len(matches) == 1 else ""
                if record != last:
                    remember("screen", dict(record, time=time.time()))
                    last = record
                update(live=dict(record, time=time.time()), screen="Merchant screen recognized")
            except (OSError, ValueError, sqlite3.Error) as exc:
                update(screen="Screen reader unavailable: " + str(exc)[:100])
    finally:
        if helper:
            helper.terminate()


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/":
            body = (ROOT / "index.html").read_bytes()
            mime = "text/html; charset=utf-8"
        elif path == "/pages.json":
            body = json.dumps(page_index(DB)).encode()
            mime = "application/json"
        elif path.startswith("/page/") and path[6:] in PAGES:
            with sqlite3.connect(DB) as con:
                row = con.execute("SELECT image FROM pages WHERE page=?", (path[6:],)).fetchone()
            if not row:
                self.send_error(404)
                return
            body, mime = row[0], "image/jpeg"
        elif path == "/journal.js":
            body, mime = (ROOT / "journal.js").read_bytes(), "text/javascript; charset=utf-8"
        elif path == "/market.json":
            with LOCK:
                body = json.dumps(STATE).encode()
            mime = "application/json"
        elif path == "/history.json":
            with sqlite3.connect(DB) as con:
                rows = con.execute("SELECT stamp,source,payload FROM observations ORDER BY rowid DESC LIMIT 30")
                body = json.dumps([dict(time=t, source=s, data=json.loads(d)) for t,s,d in rows]).encode()
            mime = "application/json"
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    init_pages(DB)
    with sqlite3.connect(DB) as con:
        con.execute("CREATE TABLE IF NOT EXISTS observations (stamp REAL, source TEXT, payload TEXT)")
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError as exc:
        if exc.winerror == 10048 and "--open" in sys.argv:
            import urllib.request
            with urllib.request.urlopen(URL + "/market.json", timeout=3) as response:
                if "save_note" in json.load(response):
                    os.startfile(URL)
                    sys.exit(0)
        raise
    for job in (watch_saves, watch_screen):
        threading.Thread(target=job, daemon=True).start()
    print(URL, flush=True)
    if "--open" in sys.argv:
        os.startfile(URL)
    server.serve_forever()
