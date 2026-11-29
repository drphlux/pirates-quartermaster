import json
import os
from pathlib import Path
import sqlite3
import struct
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import winreg
from captains_log import read_log
from charts import read_charts
from chart_art import CHART, FLAG_NAMES, installed_art, load_art

ROOT = Path(__file__).resolve().parent
PORT = 18740
URL = f"http://127.0.0.1:{PORT}"
DB = ROOT / "observations.sqlite3"
with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as key:
    SAVES = Path(os.path.expandvars(winreg.QueryValueEx(key, "Personal")[0])) / "My Games" / "Sid Meier's Pirates!"
GOODS = ["Food", "Luxuries", "Goods", "Spice", "Sugar", "Cannon"]
UPGRADES = ("Copper plating", "Cotton sails", "Triple hammocks", "Iron scantlings",
            "Chain shot", "Grape shot", "Fine grain powder", "Bronze cannon")
STATE = {"save": None, "save_only": True, "save_note": ""}
LOCK = threading.Lock()


def update(**fields):
    with LOCK:
        STATE.update(fields)


def port_intelligence(data, cities, names, header=""):
    log = cities + 128 * (32 + 148)
    world = log + 1000 * 28 + 4
    quests = world + 30 * 32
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

    now = struct.unpack_from("<I", data, world + 23 * 32 + 28)[0]
    cursor = struct.unpack_from("<I", data, quests + 64 * 32)[0]
    entries = read_log(data, log, names, cursor, now, header)
    for entry in entries:
        if entry["lead"]:
            add(entry["city"], "Captain’s Log", entry["lead"], entry["ticks"])
    relations = []
    for first in range(4):
        for second in range(first + 1, 4):
            state = struct.unpack_from("<I", data, world + (16 + first) * 32 + (second - 1) * 4)[0]
            if state == 1 or state & 255 == 255:
                relations.append(dict(nations=[first, second], state="war" if state == 1 else "peace"))
    return dict(leads=leads, ticks=now, relations=relations, log=entries)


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
    places = []
    for i, name in enumerate(names):
        city = cities + i * 32
        market = info + i * 148 + 36
        prices = list(struct.unpack_from("<6h", data, market + 34))
        if not name or data[city + 11] & 128:
            continue
        kind = integer(city + 24)
        xy = list(struct.unpack_from("<II", data, city))
        if (i < 44 or kind in (4,5,6,7)) and 0 <= xy[0] < 462 and 0 <= xy[1] < 293 and any(xy):
            variant = integer(info + i * 148 + 4)
            places.append(dict(id=i, name=name, xy=xy, kind=kind, nation=data[city+12],
                               shipwright=UPGRADES[(i + variant) % 8] if i < 44 and variant <= 2 else None,
                               population=data[city+13]*200, soldiers=data[city+14]*20))
        if not any(prices):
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
                charts=read_charts(data, info + 128*148 + 28000 + 4 + 960 + 2048 + 4),
                places=places, captain=captain, xy=position, intel=port_intelligence(data, cities, names, header),
                leaderboard=sorted(leaderboard, key=lambda row: row["rank"]) if valid_ranks else [])


def initialize_history(database):
    with sqlite3.connect(database) as con:
        con.execute("CREATE TABLE IF NOT EXISTS observations (stamp REAL, source TEXT, payload TEXT)")
        con.execute("DROP TABLE IF EXISTS pages")  # Migrate older observation databases.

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
                    remember("save", {k: v for k, v in record.items() if k != "charts"})
                    update(save=record, save_note="")
                    previous = stamp, path
            else:
                update(save_note="Waiting for a game save")
        except (OSError, ValueError, struct.error, sqlite3.Error):
            update(save_note="Waiting for a complete, supported save")
        time.sleep(2)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        cache = "no-store"
        if path == "/":
            body = (ROOT / "index.html").read_bytes()
            mime = "text/html; charset=utf-8"
        elif path == "/atlas.js":
            body, mime = (ROOT / "atlas.js").read_bytes(), "text/javascript; charset=utf-8"
        elif path == "/quartermaster.css":
            body, mime = (ROOT / "quartermaster.css").read_bytes(), "text/css; charset=utf-8"
        elif path == "/journal.js":
            body, mime = (ROOT / "journal.js").read_bytes(), "text/javascript; charset=utf-8"
        elif path.startswith("/art/"):
            asset = {"/art/caribbean.bmp": CHART, **{f"/art/{name}.png": f"flag_{name}.dds" for name in FLAG_NAMES}}.get(path)
            try:
                body, mime = load_art(asset)
            except (KeyError, OSError, ValueError, struct.error):
                self.send_error(404)
                return
            cache = "private, max-age=3600"
        elif path == "/captains-log.json":
            with LOCK:
                save = STATE["save"]
                payload = dict(file=save["file"], time=save["time"], entries=save["intel"]["log"]) if save else dict(file=None, time=None, entries=[])
            body, mime = json.dumps(payload).encode(), "application/json"
        elif path == "/market.json":
            with LOCK:
                body = json.dumps(STATE).encode()
            mime = "application/json"
        elif path == "/history.json":
            with sqlite3.connect(DB) as con:
                rows = con.execute("SELECT stamp,source,payload FROM observations WHERE source='save' ORDER BY rowid DESC LIMIT 30")
                body = json.dumps([dict(time=t, source=s, data=json.loads(d)) for t,s,d in rows]).encode()
            mime = "application/json"
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError as exc:
        if exc.winerror == 10048 and "--open" in sys.argv:
            import urllib.request
            with urllib.request.urlopen(URL + "/market.json", timeout=3) as response:
                running = json.load(response)
                if running.get("version") != "atlas-2":
                    sys.exit("Close the running Quartermaster console and launch again to load the updated atlas.")
                if "save_note" in running:
                    os.startfile(URL + "/#world")
                    sys.exit(0)
        raise
    initialize_history(DB)
    art = installed_art()
    update(version="atlas-2", chart_art=CHART in art, map_flags=[
        name if f"flag_{name}.dds" in art else None for name in FLAG_NAMES])
    threading.Thread(target=watch_saves, daemon=True).start()
    print(URL, flush=True)
    if "--open" in sys.argv:
        os.startfile(URL + "/#world")
    server.serve_forever()
