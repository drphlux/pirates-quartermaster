# Pirates’ Quartermaster

A local Windows companion for Sid Meier’s Pirates! (2004, Steam edition). The dashboard reads the newest `.pirates_savegame` in the game's Windows Documents directory. It updates after the game saves, including arrival saves.

## Run

Install Python 3.10 or newer and run **Start Pirates Quartermaster.cmd**. The server uses the Python standard library and opens <http://127.0.0.1:18740>. Close its console to stop it. When upgrading, close the previous Quartermaster console before relaunching.

## World Map

Open **World Map** to explore the Caribbean. Quartermaster draws the terrain, ship marker and named locations directly from the save. Click a marker or use the place selector for population, garrison, faction and recorded leads. Ports with market data also offer a stock and price list and a link to their briefing.

Drag to pan, scroll or pinch to zoom, and use **My ship** or **Full map** to change the view. On a keyboard, focus the map and use the arrow keys and +/−. The settlement and name switches control map detail.

## Dashboard

| View | Information |
| --- | --- |
| Port Finder | Search by commodity, distance and stock. Open a result on the map. |
| In Port | Local activity, sightings, diplomacy and trade runs from the selected port. Suggested loads use the free space you specify, your saved funds, available stock and the buyer’s gold. |
| Merchant Ledger | Prices for six commodities, stock for five and save history by port. Merchant cannon stock is unknown. |
| Status, Fleet Status and Personal Status | Crew, stores, ships, guns, wealth and quest progress. |
| Captain’s Log | Dated events reconstructed from the saved log. Unknown event codes remain visible. |
| Treasure Map | Fragment counts and completion flags for recorded treasure and quest maps. |
| World Map | Zoomable terrain, local information and priced markets. |
| Top 10 Pirates | Rankings, plunder and career statistics. |
| Pirate-O-Pedia | A short offline field guide to the companion’s views and game terms. |

Distances are straight-line map units. Prices and ship or mission reports describe the saved moment. The tracker reads game saves without modifying them. Numerical observation history is stored locally in `observations.sqlite3`. On upgrade, the old cached page images are removed.

## Development

Run `python -m unittest discover -s tests`. `GET /market.json` serves the latest decoded save. `GET /captains-log.json` returns chronological log entries and save metadata. `GET /history.json` returns recent saved observations.

Save-field interpretation draws on Jack Langsdorf’s [Pirates! save-format research](https://gist.github.com/pmartinez8241/56c8bf911646640ef3ba114959c8f2e7). The atlas and interface are drawn locally with original styling. The source is available under the [MIT license](LICENSE).
