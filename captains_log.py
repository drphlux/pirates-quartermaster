"""Read the Captain's Log from the retail Windows save format."""
import calendar
import re
import struct


FACTIONS = ("Spanish", "English", "French", "Dutch")
REPORTS = {5: "Governor sailing here", 6: "Pirate attack reported",
           15: "Pirate hunter departure", 64: "Treasure fleet reported en route"}
EVENTS = {3: "Immigrants arriving", 4: "Malaria outbreak", 7: "City captured",
          8: "Good sugar harvest", 9: "Attack on a town", 10: "Reinforcements arriving",
          21: "Settlement captured", 32: "Engaged a ship", 33: "Captured a ship",
          34: "Sank a ship", 35: "Visited", 37: "Acquired an item",
          38: "Recruited a specialist", 40: "Met the governor’s daughter",
          41: "Dueled a rival suitor", 42: "Rescued the governor’s daughter",
          43: "Married the governor’s daughter", 44: "Found pirate treasure",
          47: "Sacked a town", 48: "Defeated a notorious pirate", 49: "Marooned",
          51: "Defeated Marquis Montalban"}


def first_month(header, now):
    match = re.search(r"(\d{1,2}) ([A-Za-z]+),? (\d{4})$", header)
    if match and match[2] in calendar.month_name[1:]:
        # Retail saves advance the calendar by one month every 6000 game ticks.
        return int(match[3]) * 12 + list(calendar.month_name).index(match[2]) - 1 - now // 6000
    return None


def read_log(data, start, names, next_slot, now, header):
    base = first_month(header, now)
    # A filled circular buffer starts at its next write slot. Empty slots have no event.
    cursor = next_slot % 1000
    rows = []
    for i in range(1000):
        slot = (cursor + i) % 1000
        off = start + slot * 28
        code = data[off]
        if not code:
            continue
        subject, flag = data[off+4:off+6]
        detail, _, stamp = struct.unpack_from("<III", data, off+8)
        title = EVENTS.get(code)
        city = None
        lead = None
        if code in REPORTS:
            city, lead = subject, REPORTS[code]
        elif code == 66:
            nationality = FACTIONS[subject] + " " if subject < len(FACTIONS) else ""
            city, lead = detail, nationality + "smuggler reported en route"
        elif code == 68:
            name = {40: "Colonel Mendoza", 41: "Baron Raymondo", 42: "Marquis Montalban"}.get(detail, "Villain")
            city, lead = subject, name + " sighted"
        elif code in (39, 69):
            city, lead = detail, "Criminal captured" if code == 39 else "Wanted criminal reported"
        elif code in (16, 17, 18, 19):
            action = {16: "War declared", 17: "War ended", 18: "Peace treaty signed",
                      19: "Peace treaty cancelled"}[code]
            a, b = divmod(subject, 16)
            nations = ("Spain", "England", "France", "Holland")
            title = f"{action} — {nations[a]} and {nations[b]}" if max(a,b) < 4 else action
        elif code == 36:
            targets = [f for i, f in enumerate(FACTIONS) if detail & (1 << i)]
            title = "Governor encouraged attacks on " + " and ".join(targets) + " ships" if targets else "Received a promotion"
        elif code == 21:
            city = detail
            if flag < 4:
                title = FACTIONS[flag] + " captured a settlement"
        elif code in (3, 9, 10, 35, 40, 41, 42, 43, 47):
            city = subject
        title = lead or title or f"Unmapped event {code}"
        month = stamp // 6000
        date = f"Campaign month {month+1}"
        if base is not None:
            year, index = divmod(base + month, 12)
            date = f"{calendar.month_name[index+1]} {year}"
        rows.append(dict(slot=slot, code=code, ticks=stamp, date=date, title=title,
                         place=names[city] if city is not None and city < len(names) else "",
                         city=city, lead=lead))
    return sorted(rows, key=lambda row: row["ticks"])
