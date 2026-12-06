# BG Card Library

A Hearthstone Battlegrounds card library and comp guide.

## Run locally

```powershell
python -m http.server 8000
```

Open `http://localhost:8000`.

## Data

Card data is in `season-15.json`. Refresh it with `python build-season15.py` (requires `requests` and `beautifulsoup4`). Card art is loaded from external sources.

