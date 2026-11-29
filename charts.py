"""Turn the game's save-backed map grids into portable chart data."""
import base64
import struct
import zlib


def read_charts(data, topo):
    width, height = 462, 293
    elevations = struct.unpack_from(f"<{width * height}H", data, topo)
    # The game stores south-to-north columns. PNG scanlines run west-to-east from the north.
    pixels = bytearray()
    for y in reversed(range(height)):
        pixels.append(0)
        for i in range(y, len(elevations), height):
            h = elevations[i]
            pixels.append(0 if h == 0 else 1 if h < 40 else 2 if h < 160 else 3)

    def chunk(tag, payload):
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag + payload))

    png = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B", width, height, 8, 3, 0, 0, 0))
           + chunk(b"PLTE", bytes.fromhex("000000 c8ad74 b79860 a58955"))
           + chunk(b"tRNS", b"\x00") + chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b""))
    maps = []
    start = topo + width * height * 3  # elevation grid followed by the one-byte feature grid
    for i, name in enumerate(("Pirate treasure", "Lost relative", "Lost city", "Montalban’s hideout")):
        record = data[start + 328*i:start + 328*(i+1)]
        if len(record) != 328:
            raise ValueError("Incomplete treasure map")
        if any(record):
            missing = record[273] & 15
            maps.append(dict(name=name, pieces=4-missing.bit_count(), found=bool(record[275])))
    return {"terrain": base64.b64encode(png).decode("ascii"), "maps": maps}
