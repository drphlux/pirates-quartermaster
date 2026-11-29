"""Recognize the highlighted icon in the stock widescreen status toolbar."""
from io import BytesIO
from contextlib import closing
import sqlite3
import time


PAGES = {"status": "Status", "fleet": "Fleet Status", "personal": "Personal Status",
         "log": "Captain's Log", "treasure": "Treasure Map", "world": "World Map",
         "pirates": "Top 10 Pirates", "pedia": "Pirate-O-Pedia"}


def identify(frame):
    from PIL import Image

    if abs(frame.width / frame.height - 16 / 9) > .035:
        return None
    strip = frame.resize((960, 540), Image.Resampling.BILINEAR).convert("RGB")
    reds, parchment = [], []
    for index in range(len(PAGES)):
        x = 159 + 64 * index
        icon = strip.crop((x - 13, 483, x + 13, 512))
        rgb = iter(icon.tobytes())
        pixels = list(zip(rgb, rgb, rgb))
        reds.append(sum(r > 120 and r > g * 2.7 and r > b * 2.5 for r, g, b in pixels))
        parchment.append(sum(r > 145 and r > g * 1.04 and g > b * 1.25 and g > 100 for r, g, b in pixels))
    # At least two of the three book/chart icons should still show their paper.
    if sum(n > 230 for n in parchment[3:6]) < 2:
        return None
    first, second = sorted(reds, reverse=True)[:2]
    if first < 75 or first < 1.65 * max(second, 1):
        return None
    return tuple(PAGES)[reds.index(first)]


def init_pages(database):
    with closing(sqlite3.connect(database)) as con, con:
        con.execute("""CREATE TABLE IF NOT EXISTS pages
                    (page TEXT PRIMARY KEY, stamp REAL NOT NULL, image BLOB NOT NULL)""")


def store_page(database, page, frame, stamp=None):
    from PIL import Image

    stamp = time.time() if stamp is None else stamp
    img = frame.copy()
    img.thumbnail((1920, 1080), Image.Resampling.LANCZOS)
    encoded = BytesIO()
    img.convert("RGB").save(encoded, "JPEG", quality=88)
    with closing(sqlite3.connect(database)) as con, con:
        con.execute("""INSERT INTO pages VALUES (?,?,?) ON CONFLICT(page) DO UPDATE SET
                    stamp=excluded.stamp, image=excluded.image WHERE excluded.stamp >= pages.stamp""",
                    (page, stamp, encoded.getvalue()))


def page_index(database):
    with closing(sqlite3.connect(database)) as con:
        dates = dict(con.execute("SELECT page,stamp FROM pages"))
    return [{"id": key, "title": title, "time": dates.get(key)} for key, title in PAGES.items()]
