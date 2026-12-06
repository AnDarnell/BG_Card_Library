# BG Card Library

A searchable Hearthstone Battlegrounds card library for Season 15.

## Run locally

```powershell
python -m http.server 8000
```

Open `http://localhost:8000`. Card data is stored in `season-15.json`; card artwork is loaded from external sources.

To refresh the data, install `requests` and `beautifulsoup4`, then run:

```powershell
python build-season15.py
```

## Managing comps

The Comps tab loads composition data from `comps.json`. Create and edit comps in the app, then choose **Export JSON** to download the updated file. Replace the repository's `comps.json` with the exported file and commit it to publish the changes.

You can also use **Import JSON** to load an existing version. The description editor allows up to 2,000 characters. Type `[` and begin a card name to choose an autocomplete suggestion, or wrap a card name in square brackets, for example `[Bloodfin Scholar]`, to add a hover preview; brackets are hidden from the displayed description.

Each comp has one tribe tag (including `Other`), optional complementary tribes shown as **Good with**, a tier (`S`, `A`, `B`, `C`, or unranked), a description, and an ordered list of cards with a primary role (`core`, `addon`, or `timewarp`) and an independent `enabler` checkbox. The expanded comp view shows up to four cards per role by default; hover or focus the role heading to reveal the full group, or select the heading to toggle it. Enablers have an `E` badge on their card. You can choose a card from the comp to supply its circular artwork in the tier-list row; by default, the first Core card is used. Version 1 through 7 files are still accepted; older comps without a tribe or tier default to `Other` and unranked. Version 4 comps in tiers D–F become unranked. Old Enabler-only cards become Core cards with Enabler checked. New exports use version 8.

The Comps tab shows a tier list that can be filtered by tribe. Comps are displayed alphabetically within each tier. Expand any comp to read its full description and card breakdown; open **Manage comps** to edit the data.
