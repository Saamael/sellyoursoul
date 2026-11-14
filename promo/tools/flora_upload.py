"""Upload local files to FLORA signed-url slots.

Usage: python promo/tools/flora_upload.py <descriptor.json> <file> [<descriptor.json> <file> ...]
Each descriptor file holds the `upload_url` JSON string FLORA returned: {"url": ..., "fields": {...}}.
Form fields go first, the file last (as FLORA's upload descriptor requires).
"""
import json
import mimetypes
import sys
import urllib.request
import uuid
from pathlib import Path


def upload(desc_path: str, file_path: str) -> int:
    d = json.loads(Path(desc_path).read_text(encoding="utf-8"))
    url, fields = d["url"], d["fields"]
    boundary = "----flora" + uuid.uuid4().hex
    body = bytearray()
    for k, v in fields.items():
        body += f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode()
    data = Path(file_path).read_bytes()
    ctype = fields.get("Content-Type") or mimetypes.guess_type(file_path)[0] or "application/octet-stream"
    body += (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{Path(file_path).name}\"\r\n"
        f"Content-Type: {ctype}\r\n\r\n"
    ).encode()
    body += data + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(url, data=bytes(body), method="POST")
    req.add_header("Content-Type", f"multipart/form-data; boundary={boundary}")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            print(file_path, r.status)
            return r.status
    except urllib.error.HTTPError as e:
        print(file_path, e.code, e.read()[:300])
        return e.code


if __name__ == "__main__":
    args = sys.argv[1:]
    bad = 0
    for i in range(0, len(args), 2):
        st = upload(args[i], args[i + 1])
        bad += 0 if 200 <= st < 300 else 1
    sys.exit(1 if bad else 0)
