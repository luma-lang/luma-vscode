"""Check the store identity and shipped files without running any extension code."""

import json
from pathlib import Path
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / "package.json").read_text(encoding="utf-8"))
with ZipFile(sys.argv[1]) as package:
    corrupt = package.testzip()
    if corrupt:
        raise SystemExit(f"Corrupt package entry {corrupt}")

    metadata = ElementTree.fromstring(package.read("extension.vsixmanifest"))
    identity = metadata.find(".//{*}Identity")
    for field, key in (("Publisher", "publisher"), ("Id", "name"), ("Version", "version")):
        if identity is None or identity.get(field) != manifest[key]:
            raise SystemExit(f"Incorrect VSIX {field}")
    if json.loads(package.read("extension/package.json")) != manifest:
        raise SystemExit("Packaged extension manifest differs from the checkout")

    paths = set(package.namelist())
    if any(path.startswith(("extension/.github/", "extension/test/")) for path in paths):
        raise SystemExit("The VSIX includes repository-only files")
    for folder in ("src", "snippets", "syntaxes", "icons", "templates"):
        for source in (root / folder).rglob("*"):
            if source.is_file():
                name = "extension/" + source.relative_to(root).as_posix()
                if name not in paths or package.read(name) != source.read_bytes():
                    raise SystemExit(f"Missing or stale package entry {name}")
    for file in ("language-configuration.json", "readme.md", "LICENSE.txt"):
        if "extension/" + file not in paths:
            raise SystemExit(f"Missing {file}")

print(f"Verified {manifest['publisher']}.{manifest['name']}@{manifest['version']}")
