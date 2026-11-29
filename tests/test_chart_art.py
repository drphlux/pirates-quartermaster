import struct
import tempfile
import unittest
import zlib
from pathlib import Path

from chart_art import CHART, flag_png, index_art


class ChartArtTests(unittest.TestCase):
    def test_padded_archive_entry_and_truncated_payload(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "Pak0.FPK"
            name = bytes(c + 1 for c in CHART.encode("ascii"))
            padded = name.ljust((len(name) + 3) & ~3, b"\0")
            header = struct.pack("<III", 2, 1, len(name)) + padded
            offset = len(header) + 16
            entry = header + struct.pack("<QII", 0, 2, offset)
            path.write_bytes(entry + b"BM")
            self.assertEqual(index_art(path.parent)[CHART], (path, offset, 2))
            path.write_bytes(entry)
            self.assertEqual(index_art(path.parent), {})

    def test_flag_preserves_first_pixel_color_and_transparency(self):
        dds = bytearray(1152)
        dds[:4] = b"DDS "
        struct.pack_into("<II", dds, 12, 32, 32)
        dds[84:88] = b"DXT3"
        struct.pack_into("<QHHI", dds, 128, 15, 0xf800, 0x001f, 4)
        png = flag_png(dds)
        start = png.index(b"IDAT")
        size, = struct.unpack_from(">I", png, start-4)
        pixels = zlib.decompress(png[start+4:start+4+size])
        self.assertEqual(pixels[:9], bytes((0, 255, 0, 0, 255, 0, 0, 255, 0)))
