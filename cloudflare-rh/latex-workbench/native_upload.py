"""Bounded single-operator upload staging; no persistent manuscript storage."""
import hashlib
import re
import time

CHUNK = 1024 * 1024
UPLOAD_TTL = 600
UPLOAD_MAX_AGE = 900
SHA256 = re.compile(r"[a-f0-9]{64}\Z")


class UploadConflict(ValueError):
    pass


class Upload:
    """Caller must serialize access. Sequential chunks, exact replay only."""
    def __init__(self, job_id, engine, main, size, digest, limit, now=None):
        if type(size) is not int or not 22 <= size <= limit or not SHA256.fullmatch(digest):
            raise ValueError("invalid upload size or digest")
        self.id, self.engine, self.main = job_id, engine, main
        self.size, self.digest = size, digest
        self.data = bytearray()
        self.hasher = hashlib.sha256()
        self.created = self.touched = time.monotonic() if now is None else now

    def matches(self, engine, main, size, digest):
        return (self.engine, self.main, self.size, self.digest) == (engine, main, size, digest)

    def expired(self, now=None):
        now = time.monotonic() if now is None else now
        return now - self.touched >= UPLOAD_TTL or now - self.created >= UPLOAD_MAX_AGE

    def status(self):
        return {"status": "uploading", "job": self.id, "offset": len(self.data),
                "size": self.size, "sha256": self.digest, "chunkLimit": CHUNK}

    def append(self, offset, chunk, digest, now=None):
        if (type(offset) is not int or offset < 0 or not isinstance(chunk, bytes)
                or not 1 <= len(chunk) <= CHUNK or offset + len(chunk) > self.size
                or not SHA256.fullmatch(digest) or hashlib.sha256(chunk).hexdigest() != digest):
            raise ValueError("invalid upload chunk")
        end = offset + len(chunk)
        if offset < len(self.data):
            if end > len(self.data) or self.data[offset:end] != chunk:
                raise UploadConflict("conflicting replay")
            return self.status()
        if offset != len(self.data):
            raise UploadConflict("unexpected upload offset")
        self.data.extend(chunk)
        self.hasher.update(chunk)
        self.touched = time.monotonic() if now is None else now
        return self.status()

    def finish(self):
        if len(self.data) != self.size:
            raise UploadConflict("upload incomplete")
        if self.hasher.hexdigest() != self.digest or not self.data.startswith(b"PK\x03\x04"):
            raise ValueError("archive integrity check failed")
        return bytes(self.data)
