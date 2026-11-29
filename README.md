# Pirates’ Quartermaster

A local Windows companion for the 2004 Steam edition of Sid Meier’s Pirates! Keep the dashboard beside the game to compare merchant prices, check fleet stores and revisit the last status page you saw.

## Run

Use 64-bit Windows 10/11, Python 3.10 or newer, and an OCR language installed in Windows. The 16:9 screen reader was calibrated using a 1920 × 1080 window with the stock English interface. The save reader works independently of the widescreen mod.

From PowerShell in the source directory:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
& ".\Start Pirates Quartermaster.cmd"
```

The launcher compiles the included C# merchant OCR reader using the Windows .NET Framework compiler on first run. A writable project directory is required. Open <http://127.0.0.1:18740> on the same computer. Close the server console to stop it.

For save-only tracking, run `& ".\Start Pirates Quartermaster.cmd" --save-only` in PowerShell. This mode uses Python's standard library, skips the OCR helper build and reads saves without capturing the game window. Close any existing tracker before switching modes. Saved values update when the game writes a save. Merchant counter readings and page images require screen capture.

## Finding supplies

Port Finder opens on Food and searches within 25 map units of the ship in your latest save. Select a commodity, set the quantity and pick a radius. Lowest price breaks ties by distance. Nearest first breaks ties by price. Select a port in the list to see its bearing on the chart. Distances are straight-line game map units. Land and wind can change the actual sailing route.

Cannon stock is unknown in saves. Ports with a matching counter reading and sufficient stock are listed before unconfirmed offers.

## Pages

Open **In Port** for a briefing on the last saved port, or choose a town manually. The briefing shows nearby shipments and mission records, dated captain and criminal sightings when recorded, the local garrison, diplomatic relations and campaign progress. A ship’s association with a port is a lead. Its actual position and the availability of a player mission can change.

Set the radius and your free cargo space to see suggested loads for nearby buyers. The planner fills space with the highest margins per ton first and limits purchases by available stock, the captain’s saved gold and the buyer’s funds. Each run is an independent estimate.

| Dashboard view | Data |
| --- | --- |
| Merchant Ledger | Latest save with market prices and stock by port, plus foreground trade-screen OCR and local observation history |
| Status | Last observed page, saved crew and gold, cargo chart |
| Fleet Status | Last observed ships and specialists, saved fleet size, crew and guns |
| Personal Status | Last observed ranks and achievements, saved wealth, relatives and cities found |
| Captain's Log | Timeline decoded from the latest save, plus the last captured log image when available |
| Treasure Map | Latest visible fragment or empty map page |
| World Map | Latest visible game map and an interactive plot of saved port and player positions |
| Top 10 Pirates | Latest visible rankings, saved gold chart and statistics |
| Pirate-O-Pedia | Latest visible index or article with a recognizable toolbar |

Leave a status screen open in the foreground for at least three seconds. Each tab retains the latest recognized view, including its observation time. Select the image to inspect it at full size. Scrolling a log or opening a different map replaces the previous view on that tab. Unseen pages show a waiting message. Saved figures carry their own timestamp and can lag behind the screen.

## Data and compatibility

The server watches the newest `.pirates_savegame` in the Windows Documents game folder. Save decoding targets the retail game format shipped on Steam. The trade screen reader checks commodity rows against total stock and leaves incomplete reads out of history. Cannon stock comes from the screen. A port inferred from its price signature is labeled as a match.

Status recognition uses the selected toolbar icon and its neighboring icons. Window size, skins, hidden toolbars and graphics drivers can affect recognition. The eight most recently observed page images stay on the user's PC, one per page across all campaigns. The server stores these images and numeric observations in `observations.sqlite3`. It binds to loopback and reads game files without modifying them. Access to the local dashboard gives access to this gameplay information.

## Development

`GET /captains-log.json` returns the save filename, its modification time and the recorded events in chronological order. Each entry includes a game month, event code, game ticks, a reconstructed description and a place when known. Unknown codes remain visible. Before the first save loads the endpoint returns an empty list and null metadata.

Run `build.cmd` to rebuild the OCR executable, and `python -m unittest discover -s tests` for the regression tests. The HTTP endpoints include `/market.json`, `/history.json`, `/pages.json` and `/page/<id>`. Page IDs are listed by `/pages.json`.

Save field interpretation draws on Jack Langsdorf’s published [Pirates! save-format research](https://gist.github.com/pmartinez8241/56c8bf911646640ef3ba114959c8f2e7). All game files, saves and screenshots are supplied locally by the player. This independent companion is distributed under the [MIT license](LICENSE).
