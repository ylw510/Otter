"""Check the packaged Chrome extension against the same build, without extracting it."""

import json
import posixpath
from html.parser import HTMLParser
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]


class PageAssets(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.page = page
        self.assets = set()

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "link"):
            ref = dict(attrs).get("src" if tag == "script" else "href")
            if ref:
                path = posixpath.join(posixpath.dirname(self.page), ref)
                self.assets.add(posixpath.normpath(path).lstrip("/"))


def verify(archive, build):
    expected = {p.relative_to(build).as_posix() for p in build.rglob("*") if p.is_file()}
    with ZipFile(archive) as package:
        files = [entry for entry in package.infolist() if not entry.is_dir()]
        names = {entry.filename for entry in files}
        if len(names) != len(files):
            raise ValueError("Duplicate files in extension ZIP")
        if names != expected:
            raise ValueError(f"Missing files: {sorted(expected - names)}, unexpected: {sorted(names - expected)}")

        # Reading each member to EOF checks its CRC, even when file sizes match.
        for entry in files:
            if package.read(entry) != (build / entry.filename).read_bytes():
                raise ValueError(f"ZIP content differs from build: {entry.filename}")

        manifest = json.loads(package.read("manifest.json"))
        version = json.loads((ROOT / "extension/package.json").read_text(encoding="utf-8"))["version"]
        if manifest["manifest_version"] != 3 or manifest["version"] != version:
            raise ValueError(f"Expected Manifest V3 and extension version {version}")

        pages = {manifest["action"]["default_popup"], manifest["side_panel"]["default_path"],
                 "src/db/offscreen.html"}
        required = {manifest["background"]["service_worker"], *manifest["icons"].values(),
                    *manifest["action"]["default_icon"].values(), "phonetics/inflections.gz",
                    "reading/levels.txt", *pages}
        for script in manifest["content_scripts"]:
            required.update(script["js"])
            required.update(script.get("css", []))
        for group in manifest.get("web_accessible_resources", []):
            required.update(group["resources"])
        for page in pages:
            parser = PageAssets(page)
            parser.feed(package.read(page).decode("utf-8"))
            if not any(asset.endswith(".js") for asset in parser.assets):
                raise ValueError(f"No script found in {page}")
            required.update(parser.assets)

        nonempty = {entry.filename for entry in files if entry.file_size}
        if required - nonempty:
            raise ValueError(f"Missing or empty extension assets: {sorted(required - nonempty)}")
        if not any(name.endswith(".wasm") and "sqlite3" in name for name in nonempty):
            raise ValueError("Missing SQLite WASM module")
        print(f"Verified Otter {version}: {len(files)} files match the build, CRCs and assets OK")


if __name__ == "__main__":
    verify(ROOT / "build/releases/otter-extension.zip", ROOT / "build/extension")
