"""Read-only DJI Fly evidence capture from an Android phone over USB."""

import argparse
import os
from pathlib import Path
import re
import subprocess
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4
import json

PNG = b"\x89PNG\r\n\x1a\n"
MAX_BYTES = 8 * 1024 * 1024


def upload(frame: str, data: bytes) -> None:
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    address = urlsplit(url)
    if address.scheme != "https" or not address.hostname or not key:
        raise SystemExit("Set an HTTPS SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY locally.")
    path = f"captures/{frame}/{uuid4()}.png"
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    obj = Request(f"{url}/storage/v1/object/frames/{path}", data,
                  {**headers, "Content-Type": "image/png"}, method="POST")
    record = Request(f"{url}/rest/v1/captures",
                     json.dumps({"frame_id": frame, "object_path": path}).encode(),
                     {**headers, "Content-Type": "application/json", "Prefer": "return=minimal"}, method="POST")
    with urlopen(obj, timeout=20):
        pass
    try:
        with urlopen(record, timeout=20):
            pass
    except (HTTPError, OSError):
        cleanup = Request(f"{url}/storage/v1/object/frames/{path}", headers=headers, method="DELETE")
        try:
            with urlopen(cleanup, timeout=20):
                pass
        except (HTTPError, OSError):
            print("Metadata write failed and the object could not be removed from Storage.")
        raise
    print(f"Attached capture to {frame}. Refresh the dashboard to view it.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serial", help="Android USB serial (adb devices)")
    parser.add_argument("--site", choices=("hall", "store"), default="hall")
    parser.add_argument("--baseline", choices=("previous", "current"), default="current")
    parser.add_argument("--bay", required=True, help="Seeded table or shelf ID, for example T-02")
    parser.add_argument("--capture", type=Path, help="Save a new local PNG. Omitting it is a dry run.")
    parser.add_argument("--upload", type=Path, help="Upload a previously reviewed local PNG; never captures automatically.")
    args = parser.parse_args()
    bay_pattern = r"T-0[1-3]" if args.site == "hall" else r"A[1-3]-[1-4]"
    if not re.fullmatch(bay_pattern, args.bay):
        parser.error("--bay does not match a table or shelf at the selected site")
    if args.capture and args.upload:
        parser.error("use either --capture or --upload, not both")
    prefix = "hall-" if args.site == "hall" else ""
    frame = f"{prefix}{args.baseline}-{args.bay}"
    if args.upload:
        data = args.upload.read_bytes()
        if not data.startswith(PNG) or len(data) > MAX_BYTES:
            parser.error("--upload needs a PNG smaller than 8 MiB")
        upload(frame, data)
    elif args.capture:
        if args.capture.exists():
            parser.error("--capture destination already exists")
        cmd = ["adb", *(["-s", args.serial] if args.serial else []), "exec-out", "screencap", "-p"]
        data = subprocess.run(cmd, check=True, stdout=subprocess.PIPE, timeout=15).stdout
        if not data.startswith(PNG) or len(data) > MAX_BYTES:
            parser.error("ADB did not return a PNG under 8 MiB")
        with args.capture.open("xb") as file:
            file.write(data)
        print(f"Saved {args.capture}. Review/crop locally before any upload.")
    else:
        print(f"Dry run: would capture a screen for {frame}. No ADB calls, uploads, or taps.")


if __name__ == "__main__":
    main()
