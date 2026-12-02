"""Administrator CLI for auditing and verifying local native image revisions.

No download, tag changes, package installation, or service restart is performed.
"""
import argparse
import json
from pathlib import Path

from native_bridge import resolve_image, native_environment_lock, verify_native_environment


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", required=True)
    parser.add_argument("--verify", type=Path, help="Verify an existing reviewed environment lock")
    args = parser.parse_args()
    image = resolve_image(args.image)
    if args.verify:
        verify_native_environment(image, args.verify)
        print("Verified native environment:", image)
    else:
        print(json.dumps(native_environment_lock(image), ensure_ascii=False, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
