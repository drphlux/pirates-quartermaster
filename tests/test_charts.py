"""Check the orientation of saved terrain and the count of treasure map pieces."""
import base64
import struct
import unittest
import zlib

from charts import read_charts


class ChartTests(unittest.TestCase):
    def test_save_grid_orientation_and_partial_map(self):
        cells = 462 * 293
        data = bytearray(cells * 3 + 4 * 328)
        struct.pack_into("<H", data, 2 * 292, 100)
        data[cells * 3 + 273] = 0b1010
        chart = read_charts(data, 0)
        png = base64.b64decode(chart["terrain"])
        pos = png.index(b"IDAT")
        length = struct.unpack_from(">I", png, pos - 4)[0]
        pixels = zlib.decompress(png[pos+4:pos+4+length])
        self.assertEqual(len(pixels), 463 * 293)
        self.assertEqual(pixels[:3], bytes((0, 2, 0)))
        self.assertEqual(chart["maps"], [dict(name="Pirate treasure", pieces=2, found=False)])
