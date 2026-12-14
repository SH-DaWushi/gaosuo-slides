"""Offline packaging tests. Run directly: python -B scripts/test_release.py."""

import hashlib
import io
import os
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

import release


class ReleaseTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        self.root = self.base / "project"
        self.root.mkdir()
        for name in release.MEMBERS:
            path = self.root / name
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(("fixture: " + name + "\n").encode("utf-8"))
        (self.root / "unrelated.txt").write_text("not in the release", encoding="utf-8")

    def build(self, folder="out"):
        out = self.base / folder
        release.build(self.root, out)
        return out / release.ZIP_NAME

    def replace_blob(self, path, blob):
        path.write_bytes(blob)
        path.with_name(path.name + ".sha256").write_bytes(
            release.checksum_line(hashlib.sha256(blob).hexdigest()))

    def test_reproducible_and_independent(self):
        one = self.build("one")
        for name in release.MEMBERS:
            os.utime(self.root / name, (1000000000, 1000000000))
        two = self.build("two")
        self.assertEqual(one.read_bytes(), two.read_bytes())
        self.root.rename(self.base / "detached-source")
        self.assertEqual(release.verify(one), release.verify(two))
        with zipfile.ZipFile(one) as z:
            self.assertEqual(z.namelist(), list(release.MEMBERS))

    def test_cli_from_clean_checkout_and_standalone_verifier(self):
        script = self.root / "scripts" / "release.py"
        script.parent.mkdir()
        script.write_bytes(Path(release.__file__).read_bytes())
        run = lambda *args: subprocess.run(
            [sys.executable, "-B", *map(str, args)], cwd=self.base,
            capture_output=True, text=True, check=True)
        run(script, "build")
        pkg = self.root / "dist" / "v0.1.0"
        self.assertEqual(sorted(p.name for p in pkg.iterdir()),
                         [release.ZIP_NAME, release.ZIP_NAME + ".sha256"])
        with self.assertRaises(subprocess.CalledProcessError):
            run(script, "build")
        elsewhere = self.base / "recipient"
        pkg.rename(elsewhere)
        single = elsewhere / "verify.py"
        script.rename(single)
        self.root.rename(self.base / "gone")
        result = run(single, "verify", elsewhere / release.ZIP_NAME)
        self.assertIn("OK: 10 files; SHA-256", result.stdout)

    def test_existing_directory_preserved(self):
        old = self.base / "old"
        old.mkdir()
        (old / "note").write_bytes(b"keep")
        with self.assertRaisesRegex(ValueError, "already exists"):
            release.build(self.root, old)
        self.assertEqual(list(old.iterdir()), [old / "note"])
        self.assertEqual((old / "note").read_bytes(), b"keep")

    def test_missing_input_does_not_publish(self):
        (self.root / "index.html").unlink()
        with self.assertRaises(FileNotFoundError):
            self.build()
        self.assertFalse((self.base / "out").exists())

    def test_local_path_rejected(self):
        (self.root / "README.md").write_bytes(b"Local sample: X:/example/path")
        with self.assertRaisesRegex(ValueError, "machine-specific"):
            self.build()

    def test_sidecar_and_trusted_digest(self):
        path = self.build()
        with self.assertRaisesRegex(ValueError, "trusted SHA-256 mismatch"):
            release.verify(path, "0" * 64)
        with path.open("ab") as damaged:
            damaged.write(b"changed")
        with self.assertRaisesRegex(ValueError, "sidecar mismatch"):
            release.verify(path)

    def test_unlisted_entry_rejected_with_matching_sidecar(self):
        path = self.build()
        buf = io.BytesIO(path.read_bytes())
        with zipfile.ZipFile(buf, "a") as z:
            z.writestr("../escape.txt", b"not allowed")
        self.replace_blob(path, buf.getvalue())
        with self.assertRaisesRegex(ValueError, "ZIP entry"):
            release.verify(path)

    def test_extra_bytes_rejected_with_matching_sidecar(self):
        path = self.build()
        self.replace_blob(path, path.read_bytes() + b"appended")
        with self.assertRaisesRegex(ValueError, "canonical"):
            release.verify(path)


if __name__ == "__main__":
    unittest.main()
