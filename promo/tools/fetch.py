"""Download FLORA outputs to local paths.

Usage: python promo/tools/fetch.py <url> <dest> [<url> <dest> ...]
Only media.flora.ai URLs are accepted (generation outputs we created).
"""
import sys
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

ALLOWED = {"media.flora.ai"}


def main(args: list[str]) -> int:
    bad = 0
    for i in range(0, len(args), 2):
        url, dest = args[i], Path(args[i + 1])
        host = urlparse(url).hostname or ""
        if host not in ALLOWED:
            print("refused (host not allowed):", host)
            bad += 1
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(url, headers={"User-Agent": "sys-promo-fetch/1.0"})
        with urllib.request.urlopen(req, timeout=180) as r, open(dest, "wb") as f:
            f.write(r.read())
        print(dest, dest.stat().st_size)
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
