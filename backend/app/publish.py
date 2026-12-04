"""Build a static site from the open tour.

The output is the built Angular application with the working directory
alongside it under `tour-data/` — the same relative paths the editor serves,
so the viewer code is identical in both. Unzip it onto any static host.

The `tour-data/` prefix is not cosmetic: Angular's build already emits a
`media/` directory for Leaflet's bundled marker images. If tour media were
published to `media/` at the root, the two would collide and overwrite each
other. Keeping tour media under `tour-data/media/` keeps them apart.

Publishing reads two fields of the document: the tour's `icon`, which is
written into the zip's `index.html` as the page's icon link, and its `title`,
written in as the page's `<title>`. It also takes the tour's three boot
colours from the caller (they are computed from the tour's theme in the
editor, not stored in the document) and writes them onto the `<html>` tag,
so the loader can be drawn in them before any script has run.
"""

from __future__ import annotations

import html as htmllib
import json
import re
import stat
import time
import zipfile
from pathlib import Path

from pydantic import ValidationError

from .migration import migrate
from .models import Tour

_HTML_TAG = re.compile(r"<html\b([^>]*)>", re.IGNORECASE)
_TITLE = re.compile(r"<title\b[^>]*>.*?</title>", re.IGNORECASE | re.DOTALL)
_HEX_COLOUR = re.compile(r"#[0-9a-f]{6}")
_ICON_LINK = re.compile(r"""<link\b[^>]*\brel=["']icon["'][^>]*>""", re.IGNORECASE)


def mark_published(html: str) -> str:
    """Add the valueless `data-published` attribute to the first `<html>` tag.

    A published page reads this to know it is published and never probes
    `/api`. Inserted after whatever attributes the tag already carries; a no-op
    if the tag already has the mark or there is no `<html` tag at all.

    Not hardened against a literal `>` inside an attribute value or a
    self-closing `<html/>`: both are unreachable for a file this project
    builds itself, so do not "fix" them.
    """
    match = _HTML_TAG.search(html)
    if match is None or re.search(r"(?<![\w-])data-published\b", match.group(1)):
        return html
    at = match.end(1)
    return html[:at] + " data-published" + html[at:]


def set_icon(html: str, media_id: str) -> str:
    """Replace the first `<link rel="icon">` with one naming the tour's icon.

    The icon is served from `tour-data/media/`, where the session's media
    ships. A no-op if the page has no such link. The id is escaped into the
    attribute.

    Not hardened against a literal `>` inside an attribute value: unreachable
    for a file this project builds itself, so do not "fix" it.
    """
    href = htmllib.escape(f"tour-data/media/{media_id}", quote=True)
    link = f'<link rel="icon" type="image/png" href="{href}">'
    return _ICON_LINK.sub(lambda _: link, html, count=1)


def set_boot_colours(html: str, paper: str, accent: str, muted: str) -> str:
    """Write the tour's boot colours as custom properties on the `<html>` tag.

    The icon loader on a published page is drawn before the viewer has loaded
    the tour, so it cannot read the tour's theme; these properties carry the
    colours it needs. They go on the `<html>` tag, appended to its `style` if
    it has one, so they are in the first bytes the browser parses.

    The values arrive as query strings and land inside an attribute, so each
    must be exactly a lowercase `#rrggbb`. Anything else, in any one of the
    three, and `html` is returned unchanged: the whole triple is dropped, never
    escaped and written, because a page with some of the colours would paint a
    mismatched loader. No normalising either: uppercase is refused too. A
    no-op if there is no `<html` tag.

    Not hardened against a literal `>` inside an attribute value: unreachable
    for a file this project builds itself, so do not "fix" it.
    """
    if not all(_HEX_COLOUR.fullmatch(c) for c in (paper, accent, muted)):
        return html
    match = _HTML_TAG.search(html)
    if match is None:
        return html
    props = f"--boot-paper: {paper}; --boot-accent: {accent}; --boot-muted: {muted}"
    attrs = match.group(1)
    existing = re.search(r"""\bstyle=(["'])(.*?)\1""", attrs, re.IGNORECASE | re.DOTALL)
    if existing:
        body = existing.group(2).rstrip().rstrip(";")
        joined = f"{body}; {props}" if body else props
        attrs = (
            attrs[: existing.start(2)] + joined + attrs[existing.end(2) :]
        )
        return html[: match.start(1)] + attrs + html[match.end(1) :]
    at = match.end(1)
    return html[:at] + f' style="{props}"' + html[at:]


def set_title(html: str, title: str) -> str:
    """Replace the first `<title>` element with one naming the tour.

    The viewer sets the same title once it loads; this puts it in the page
    beforehand, for the tab and for link previews. A no-op if the page has
    no title. The text is escaped.
    """
    element = f"<title>{htmllib.escape(title, quote=False)}</title>"
    return _TITLE.sub(lambda _: element, html, count=1)


def _add(zf: zipfile.ZipFile, path: Path, arc: str, data: bytes) -> None:
    """Write `data` as `arc`, mtime from `path`, mode always 0o644.

    The session directory is private (0o600) by design, but a published zip is
    public web content, so the source's mode is deliberately not copied.
    """
    info = zipfile.ZipInfo(arc, time.localtime(max(path.stat().st_mtime, 315532800))[:6])
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = (0o644 | stat.S_IFREG) << 16
    zf.writestr(info, data)


class PublishError(Exception):
    """Publishing could not proceed. The message is shown to the author."""


def build_site(
    session_path: Path,
    dist: Path,
    out_zip: Path,
    boot_colours: tuple[str, str, str] | None = None,
) -> None:
    session_path, dist = Path(session_path), Path(dist)

    if not (session_path / "tour.json").is_file():
        raise PublishError("no tour is open, so there is nothing to publish")
    if not (dist / "index.html").is_file():
        raise PublishError(
            f"no built application at {dist}: run `make build` first"
        )

    try:
        tour = Tour.model_validate(
            migrate(json.loads((session_path / "tour.json").read_text("utf-8")))
        )
    except (ValueError, ValidationError) as exc:
        raise PublishError(f"the open tour could not be read: {exc}") from exc

    out_zip.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_zip, "w", zipfile.ZIP_DEFLATED) as zf:
        # Dotfiles are skipped in both trees: in the session directory they
        # are the half-written `.<name>.*.tmp` files of session.py's atomic
        # replace, which must never ship; in dist they are build-tool litter.
        for path in sorted(dist.rglob("*")):
            if path.is_file() and not path.name.startswith("."):
                arc = path.relative_to(dist).as_posix()
                data = path.read_bytes()
                if arc == "index.html":
                    # Marked in the zip only; the file on disk serves the
                    # authoring host and must stay unmarked.
                    data = mark_published(data.decode("utf-8")).encode("utf-8")
                    if tour.icon:
                        data = set_icon(data.decode("utf-8"), tour.icon).encode("utf-8")
                    if tour.title:
                        data = set_title(data.decode("utf-8"), tour.title).encode("utf-8")
                    if boot_colours:
                        data = set_boot_colours(
                            data.decode("utf-8"), *boot_colours
                        ).encode("utf-8")
                _add(zf, path, arc, data)
        for path in sorted(session_path.rglob("*")):
            if path.is_file() and not path.name.startswith("."):
                arc = Path("tour-data") / path.relative_to(session_path)
                _add(zf, path, arc.as_posix(), path.read_bytes())
