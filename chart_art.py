"""Read the installed game's world chart and map flags for the local dashboard."""
import functools
import os
import struct
import zlib
from pathlib import Path


FLAG_NAMES = ("spanish", "english", "french", "dutch", "pirate", "indian", "mission")
CHART = "caribbeanmap6.bmp"
WANTED = {CHART, *(f"flag_{name}.dds" for name in FLAG_NAMES)}


def index_art(directory):
    entries = {}
    for archive in sorted(directory.glob("Pak*.FPK")):
        try:
            with archive.open("rb") as stream:
                limit = os.fstat(stream.fileno()).st_size
                version, count = struct.unpack("<II", stream.read(8))
                if version != 2 or count > 50000:
                    continue
                for _ in range(count):
                    length, = struct.unpack("<I", stream.read(4))
                    if not 0 < length <= 1024:
                        break
                    padded = stream.read((length + 3) & ~3)
                    name = bytes((n - 1) & 255 for n in padded[:length]).decode("latin1").lower()
                    _, size, offset = struct.unpack("<QII", stream.read(16))
                    if name in WANTED and 0 < size <= 32_000_000 and offset + size <= limit:
                        entries[name] = (archive, offset, size)
        except (OSError, struct.error):
            continue
    return entries


@functools.lru_cache(maxsize=1)
def installed_art():
    game = Path(os.environ.get("PIRATES_GAME_DIR") or Path(__file__).resolve().parent.parent)
    return index_art(game / "Assets")


def flag_png(dds):
    """Decode the 32-pixel DXT3 map icons, including their explicit alpha channel."""
    width = height = 32
    if (len(dds) != 1152 or dds[:4] != b"DDS " or dds[84:88] != b"DXT3"
            or struct.unpack_from("<II", dds, 12) != (height, width)):
        raise ValueError("Unsupported flag texture")
    stride = 1 + width * 4
    pixels = bytearray(height * stride)
    for block, (alpha, first, second, indices) in enumerate(struct.iter_unpack("<QHHI", dds[128:])):
        def rgb565(v):
            return ((v >> 11) * 255 // 31, (v >> 5 & 63) * 255 // 63, (v & 31) * 255 // 31)
        a, b = rgb565(first), rgb565(second)
        colors = [a, b, tuple((2*x+y)//3 for x,y in zip(a,b)), tuple((x+2*y)//3 for x,y in zip(a,b))]
        for n in range(16):
            x = block % 8 * 4 + n % 4
            y = block // 8 * 4 + n // 4
            start = y * stride + 1 + x * 4
            pixels[start:start+4] = bytes((*colors[(indices >> (2*n)) & 3], ((alpha >> (4*n)) & 15)*17))
    def chunk(tag, value):
        return struct.pack(">I", len(value)) + tag + value + struct.pack(">I", zlib.crc32(tag + value))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B", width, height, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b""))


@functools.lru_cache(maxsize=8)
def load_art(name):
    path, offset, size = installed_art()[name]
    with path.open("rb") as stream:
        stream.seek(offset)
        body = stream.read(size)
    if len(body) != size:
        raise ValueError("Incomplete chart artwork")
    if name == CHART:
        if body[:2] != b"BM" or struct.unpack_from("<ii", body, 18) != (6144, 3870):
            raise ValueError("Unsupported Caribbean chart")
        return body, "image/bmp"
    return flag_png(body), "image/png"
