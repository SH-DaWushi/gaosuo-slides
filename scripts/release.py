#!/usr/bin/env python3
"""Build or independently check the offline Gaosuo Slides V1 release (stdlib only)."""

import argparse
import hashlib
import io
import re
import stat
import tempfile
import zipfile
from pathlib import Path

ZIP_NAME = "gaosuo-slides-v0.1.0.zip"
MEMBERS = tuple(sorted((
    "index.html", "editor.js", "editor.css", "core.js", "demo.js",
    "examples/demo.html", "LICENSE", "README.md",
    "docs/ai-authoring.md", "docs/format.md",
)))
EPOCH = (1980, 1, 1, 0, 0, 0)
MAX_ARCHIVE = 64 * 1024 * 1024
MAX_MEMBER = 32 * 1024 * 1024
LOCAL_PATH = re.compile(r"(?i)(?:\b[a-z]:[\\/]|/(?:home|Users|Volumes)/[^/\s]+/|/mnt/[a-z]/)")


def read_limited(path, limit):
    if not path.is_file() or path.stat().st_size > limit:
        raise ValueError(f"not a regular file within the size limit: {path.name}")
    with path.open("rb") as stream:
        data = stream.read(limit + 1)
    if len(data) > limit:
        raise ValueError(f"file grew beyond the size limit: {path.name}")
    return data


def check_text(name, data):
    if not data or b"\0" in data:
        raise ValueError(f"empty or binary release input: {name}")
    if LOCAL_PATH.search(data.decode("utf-8")):
        raise ValueError(f"possible machine-specific path in {name}; review the source")


def source_data(root, name):
    path = root
    for part in name.split("/"):
        path /= part
        meta = path.lstat()
        if stat.S_ISLNK(meta.st_mode) or getattr(meta, "st_file_attributes", 0) & 0x400:
            raise ValueError(f"linked source or directory not allowed: {name}")
    data = read_limited(path, MAX_MEMBER)
    check_text(name, data)
    return data


def add_member(archive, name, data):
    entry = zipfile.ZipInfo(name, EPOCH)
    entry.create_system = 3  # Unix; do not inherit the build host.
    entry.external_attr = 0o100644 << 16
    entry.compress_type = zipfile.ZIP_STORED
    archive.writestr(entry, data)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def checksum_line(digest):
    return f"{digest}  {ZIP_NAME}\n".encode("ascii")


def check_archive(blob):
    """Use only release bytes. Restore allowed files to a disposable empty directory."""
    with tempfile.TemporaryDirectory(prefix="gaosuo-verify-") as tmp, io.BytesIO() as canonical:
        with zipfile.ZipFile(io.BytesIO(blob)) as src, zipfile.ZipFile(canonical, "w") as dst:
            entries = src.infolist()
            if [item.orig_filename for item in entries] != list(MEMBERS):
                raise ValueError("missing, extra, duplicate, renamed or out-of-order ZIP entry")
            for name, item in zip(MEMBERS, entries):
                if (item.compress_type != zipfile.ZIP_STORED or item.flag_bits != 0
                        or item.compress_size != item.file_size or item.file_size > MAX_MEMBER):
                    raise ValueError(f"unexpected member encoding or size: {name}")
                data = src.read(item)  # Includes CRC verification.
                check_text(name, data)
                path = Path(tmp, *name.split("/"))  # Local allowlist, never archive-controlled.
                path.parent.mkdir(exist_ok=True)
                with path.open("xb") as dest:
                    dest.write(data)
                add_member(dst, name, read_limited(path, MAX_MEMBER))
        if canonical.getvalue() != blob:
            raise ValueError("ZIP bytes differ from canonical reconstruction after extraction")


def build(root, output):
    # Validate everything in memory before creating the new destination. No copying trees.
    if output.exists() or output.is_symlink():
        raise ValueError(f"output already exists; choose a NEW directory: {output}")
    with io.BytesIO() as buf:
        with zipfile.ZipFile(buf, "w") as archive:
            for name in MEMBERS:
                data = source_data(root, name)
                if buf.tell() + len(data) > MAX_ARCHIVE:
                    raise ValueError("release exceeds the archive size limit")
                add_member(archive, name, data)
        blob = buf.getvalue()
    if len(blob) > MAX_ARCHIVE:
        raise ValueError("release exceeds the archive size limit")
    check_archive(blob)
    digest = sha(blob)
    if output == root / "dist" / "v0.1.0":
        output.parent.mkdir(exist_ok=True)
        meta = output.parent.lstat()
        if stat.S_ISLNK(meta.st_mode) or getattr(meta, "st_file_attributes", 0) & 0x400:
            raise ValueError("dist must be a regular directory, not a filesystem link")
    output.mkdir()  # Atomic reservation; the parent must exist. Never reuse a directory.
    with (output / ZIP_NAME).open("xb") as dest:
        dest.write(blob)
    with (output / (ZIP_NAME + ".sha256")).open("xb") as dest:
        dest.write(checksum_line(digest))
    return digest


def verify(path, trusted=None):
    if path.name != ZIP_NAME:
        raise ValueError(f"expected archive name: {ZIP_NAME}")
    sidecar = path.with_name(ZIP_NAME + ".sha256")
    blob = read_limited(path, MAX_ARCHIVE)
    digest = sha(blob)
    if read_limited(sidecar, 256) != checksum_line(digest):
        raise ValueError("SHA-256 sidecar mismatch")
    if trusted is not None and trusted.lower() != digest:
        raise ValueError("trusted SHA-256 mismatch")
    check_archive(blob)
    return digest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    cmds = parser.add_subparsers(dest="action", required=True)
    root = Path(__file__).resolve().parent.parent
    build_cmd = cmds.add_parser("build", help="build into a NEW directory; default: dist/v0.1.0/")
    build_cmd.add_argument("--out-dir", type=Path, default=root / "dist" / "v0.1.0")
    verify_cmd = cmds.add_parser("verify", help="verify ZIP, adjacent .sha256, and temporary extraction")
    verify_cmd.add_argument("archive", type=Path)
    verify_cmd.add_argument("--expected-sha256", help="optional independently obtained trusted digest")
    args = parser.parse_args()
    try:
        if args.action == "build":
            digest = build(root, args.out_dir)
            path = args.out_dir / ZIP_NAME
        else:
            path = args.archive
            digest = verify(path, args.expected_sha256)
    except (OSError, ValueError, zipfile.BadZipFile, RuntimeError) as error:
        parser.exit(1, f"release: {error}\n")
    print(f"OK: {len(MEMBERS)} files; SHA-256 {digest}  {path}")


if __name__ == "__main__":
    main()
