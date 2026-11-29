import sqlite3
import tempfile
import unittest
from pathlib import Path
from PIL import Image, ImageDraw
from pages import PAGES, identify, init_pages, page_index, store_page


def toolbar(active):
    frame = Image.new("RGB", (960, 540), "#27597f")
    draw = ImageDraw.Draw(frame)
    for i in [3, 4, 5]:
        x = 159 + 64 * i
        draw.rectangle((x-12, 484, x+12, 510), fill="#eab866")
    x = 159 + 64 * active
    draw.rectangle((x-11, 485, x+11, 508), fill="#df3125")
    return frame


class JournalTests(unittest.TestCase):
    def test_selected_page(self):
        for i, key in enumerate(PAGES):
            self.assertEqual(identify(toolbar(i)), key)
        self.assertIsNone(identify(Image.new("RGB", (960, 540), "red")))

    def test_replace_only_the_selected_page(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "local.sqlite3"
            init_pages(path)
            store_page(path, "log", toolbar(3), 20)
            store_page(path, "log", toolbar(3), 10)
            store_page(path, "fleet", toolbar(1), 30)
            dates = {p["id"]: p["time"] for p in page_index(path)}
            self.assertEqual(dates["log"], 20)
            self.assertEqual(dates["fleet"], 30)
            self.assertIsNone(dates["world"])
            with sqlite3.connect(path) as con:
                self.assertEqual(con.execute("SELECT COUNT(*) FROM pages").fetchone()[0], 2)
            con.close()
