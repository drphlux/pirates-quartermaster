import struct
import unittest

from captains_log import read_log
from ledger import port_intelligence


class IntelligenceTests(unittest.TestCase):
    def test_saved_timeline_preserves_unknown_events_and_wrap_order(self):
        data = bytearray(1000 * 28)
        for slot, code in ((999, 35), (0, 201)):
            data[slot * 28] = code
            struct.pack_into("<I", data, slot * 28 + 16, 12000)
        rows = read_log(data, 0, ["Montserrat"], 1, 18166, "Incognito|1 April, 1660")
        self.assertEqual([row["date"] for row in rows], ["March 1660"] * 2)
        self.assertEqual([(r["title"], r["place"]) for r in rows],
                         [("Visited", "Montserrat"), ("Unmapped event 201", "")])

    def test_separates_world_activity_from_historical_sightings(self):
        log = 128 * (32 + 148)
        world = log + 28000 + 4
        quests = world + 960
        data = bytearray(quests + 64 * 32 + 4)
        struct.pack_into("<II", data, 0, 418, 113)
        struct.pack_into("<6i", data, quests, 14, 0, 0, 12, 1200, 14)
        data[log] = 68
        struct.pack_into("<III", data, log + 8, 41, 0, 1200)
        data[log + 28] = 66
        struct.pack_into("<I", data, log + 36, 255)
        result = port_intelligence(data, 0, ["Montserrat"])
        self.assertEqual([(r["title"], r["source"], r["stamp"]) for r in result["leads"]],
                         [("Grain shipment", "World activity", None),
                          ("Baron Raymondo sighted", "Captain’s Log", 1200)])
