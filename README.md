# Pirates’ Quartermaster

**Pirates' Quartermaster starts a local web server on your Windows PC** for Sid Meier's Pirates! (2004, Steam edition). Double-click `Start Pirates Quartermaster.cmd` and the launcher opens the World Map in your browser. The dashboard address is **http://127.0.0.1:18740**. That address points back to your own PC, so the dashboard is accessible only from that computer. Once installed, Quartermaster works offline.

While the server is running, it checks your game's save folder every two seconds. When it finds a new or updated save, it reads the file and the dashboard refreshes automatically. Your ship's position, prices and reports all describe the moment the game last saved. To see a trade you just made, save the game again.

Use the dashboard to find **which nearby port has cheap food in stock**, compare the **highest price in range** for cargo you want to sell, or click a town on the map to inspect its merchant, garrison and shipwright. You can also review your fleet, crew, Captain's Log and recorded mission leads. Quartermaster reads your saves without changing them and keeps its observation history on your PC.

## Installation guide for Windows (Steam)

Do this once on the PC where you play Sid Meier's Pirates! You can do the whole setup with File Explorer and your browser.

1. **Install Python.** Skip this step if you already have Python 3.10 or newer. For a typical Intel or AMD Windows PC, choose **Windows installer (64-bit)** under a stable Python 3 release. Open the downloaded installer, tick **Add python.exe to PATH** on the first screen, then click **Install Now**. [Download Python for Windows](https://www.python.org/downloads/windows/)

2. **Download and unpack Quartermaster.** Download the ZIP below. In **Downloads**, right-click `pirates-quartermaster-main.zip`, choose **Extract All…**, then **Extract**. Open the extracted folders until you can see **Start Pirates Quartermaster.cmd** and **ledger.py** together. [Download Quartermaster ZIP](https://github.com/drphlux/pirates-quartermaster/archive/refs/heads/main.zip)

3. **Find your Pirates! folder.** In the Steam **Library**, right-click **Sid Meier's Pirates!** and choose **Manage → Browse local files**. File Explorer opens the folder containing **Pirates!.exe** and **Assets**. Leave that window open.

4. **Copy Quartermaster into the game folder.** In the Downloads window, go up one level and copy the **folder** that contains the launcher and `ledger.py`. Paste that folder into the game folder you opened in step 3. Open the pasted folder. The launcher should now be exactly one folder below **Pirates!.exe**, for example `Sid Meier's Pirates!\pirates-quartermaster-main\Start Pirates Quartermaster.cmd`.

5. **Start the local web server.** Double-click **Start Pirates Quartermaster.cmd** in the pasted folder. Windows may hide the `.cmd` ending and show it as **Start Pirates Quartermaster**. The terminal window runs the server and prints its address. Your browser opens the dashboard in a separate window or tab. Leave the terminal open while playing. [Open the World Map on this PC](http://127.0.0.1:18740/#world)

6. **Check that it sees your game.** Load your captain in Pirates! and save the game. Within a few seconds, the dashboard should show your captain's name and a save time. Click **My ship**, then select a port to see its prices and stock. The footer says **Original game chart** when Quartermaster finds the installed map artwork.

### Starting and stopping next time

Double-click the same launcher whenever you want the dashboard. Close the **Pirates' Quartermaster** terminal window to stop the service. Closing the browser tab leaves the service running.

### Common first-run problems

| What you see | What to do |
| --- | --- |
| The launcher asks for Python 3.10 or newer. | Complete step 1, close the launcher window, then double-click the launcher again. |
| The browser says it cannot connect. | Start Quartermaster with the launcher and leave its terminal open. When the terminal prints `http://127.0.0.1:18740`, refresh the browser tab. |
| The dashboard says **Waiting for a game save**. | Make a save in the game. Look in **Documents → My Games → Sid Meier's Pirates!** for a file ending in `.pirates_savegame`. Quartermaster checks the Documents folder for your Windows account. |
| The map footer says **Save terrain**. | Check the folder layout in step 4. The folder containing the launcher should sit directly beside the game's **Assets** folder. Close the Quartermaster terminal and launch it again after moving the folder. |

To **update** an existing installation, close the Quartermaster terminal, extract a fresh ZIP, and copy the files from inside the extracted project folder into your existing Quartermaster folder. Choose **Replace the files in the destination**, then start the launcher again. This preserves your local history in `observations.sqlite3`.

## World Map

Quartermaster opens on the World Map. It reads the original 6144 × 3870 parchment chart and national flag icons from the game's installed `Assets/Pak*.FPK` archives. Place the project folder inside the game directory or set `PIRATES_GAME_DIR` to your game directory before starting. With no installed artwork it uses the terrain grid in the save. The public project contains only code.

Select **Chart layer → Food** or another commodity. **Show** switches port labels between price per unit and merchant stock. The sidebar lists the five nearest suppliers with known stock, measured from your saved ship. Click a supplier, a marker or its label to inspect the full market, merchant purse, garrison, population, shipwright upgrade and recorded local reports. Cannon prices are available. Merchant cannon quantities remain unknown.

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

Distances are straight-line map units. Prices and ship or mission reports describe the saved moment. The tracker reads game saves without modifying them. Numerical observation history is stored locally in `observations.sqlite3`.

## Development

Run `python -m unittest discover -s tests`. `GET /market.json` serves the latest decoded save. `GET /captains-log.json` returns chronological log entries and save metadata. `GET /history.json` returns recent saved observations.

Save-field interpretation draws on Jack Langsdorf's [Pirates! save-format research](https://gist.github.com/pmartinez8241/56c8bf911646640ef3ba114959c8f2e7). The source is available under the [MIT license](LICENSE). Game artwork is loaded locally from the player's installation.
