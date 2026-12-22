"""
secure_vault.py — OS-backed encrypted credential vault for AIVIS / NEXUS AI.

Security guarantees:
- On Windows, stores protected OAuth tokens in Windows Credential Manager via
  Advapi32 (CredWriteW / CredReadW / CredDeleteW).
- Never stores raw account passwords.
- Never writes secrets to SQLite, ordinary logs, or frontend code.
- Provides a local authenticated-encrypted fallback (PBKDF2-HMAC-SHA256 +
  HMAC-SHA256 keystream + tag) scoped per user_id when OS Credential Manager
  is unavailable (e.g. headless Linux / CI tests).
"""

from __future__ import annotations

import base64
import ctypes
import hashlib
import hmac
import json
import os
import secrets
import sys
import tempfile
from ctypes import wintypes
from pathlib import Path
from typing import Optional

SERVICE_PREFIX = "AIVIS_NEXUS_VAULT"
CRED_TYPE_GENERIC = 1
CRED_PERSIST_LOCAL_MACHINE = 2

_FORBIDDEN_SECRET_KEYS = {"password", "raw_password", "passwd", "pwd"}


def _reject_raw_password(payload: dict) -> None:
    lowered = {str(k).lower() for k in payload.keys()}
    bad = lowered.intersection(_FORBIDDEN_SECRET_KEYS)
    if bad:
        raise ValueError(
            f"Refusing to store forbidden raw password field(s): {sorted(bad)}. "
            "Use OAuth 2.0 tokens or official session mechanisms only."
        )


def _derive_key(master_secret: bytes, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", master_secret, salt, 120_000, dklen=32)


def _keystream(key: bytes, nonce: bytes, length: int) -> bytes:
    blocks = []
    counter = 0
    total = 0
    while total < length:
        msg = nonce + counter.to_bytes(8, "big")
        block = hmac.new(key, msg, hashlib.sha256).digest()
        blocks.append(block)
        total += len(block)
        counter += 1
    return b"".join(blocks)[:length]


def _encrypt_blob(plaintext: bytes, master_secret: bytes) -> str:
    salt = secrets.token_bytes(16)
    nonce = secrets.token_bytes(16)
    key = _derive_key(master_secret, salt)
    stream = _keystream(key, nonce, len(plaintext))
    ciphertext = bytes(a ^ b for a, b in zip(plaintext, stream))
    mac = hmac.new(key, salt + nonce + ciphertext, hashlib.sha256).digest()
    return base64.b64encode(salt + nonce + mac + ciphertext).decode("ascii")


def _decrypt_blob(encoded: str, master_secret: bytes) -> bytes:
    raw = base64.b64decode(encoded.encode("ascii"))
    if len(raw) < 64:
        raise ValueError("Corrupted vault entry.")
    salt = raw[:16]
    nonce = raw[16:32]
    mac = raw[32:64]
    ciphertext = raw[64:]
    key = _derive_key(master_secret, salt)
    expected_mac = hmac.new(key, salt + nonce + ciphertext, hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected_mac):
        raise ValueError("Vault integrity check failed (invalid key or tampered data).")
    stream = _keystream(key, nonce, len(ciphertext))
    return bytes(a ^ b for a, b in zip(ciphertext, stream))


class _CREDENTIALW(ctypes.Structure):
    _fields_ = [
        ("Flags", wintypes.DWORD),
        ("Type", wintypes.DWORD),
        ("TargetName", wintypes.LPWSTR),
        ("Comment", wintypes.LPWSTR),
        ("LastWritten", wintypes.FILETIME),
        ("CredentialBlobSize", wintypes.DWORD),
        ("CredentialBlob", ctypes.POINTER(ctypes.c_byte)),
        ("Persist", wintypes.DWORD),
        ("AttributeCount", wintypes.DWORD),
        ("Attributes", ctypes.c_void_p),
        ("TargetAlias", wintypes.LPWSTR),
        ("UserName", wintypes.LPWSTR),
    ]


class SecureVault:
    """Per-user encrypted secret vault backed by Windows Credential Manager when available."""

    def __init__(self, fallback_dir: Optional[str | Path] = None, master_key: Optional[str] = None):
        self._use_wincred = sys.platform == "win32" and os.environ.get("AIVIS_VAULT_FORCE_FILE") != "1"
        base_dir = Path(fallback_dir) if fallback_dir else Path(os.getcwd()) / "data" / "vault"
        self._fallback_dir = base_dir
        self._fallback_dir.mkdir(parents=True, exist_ok=True)
        raw_key = master_key or os.environ.get("AIVIS_VAULT_KEY") or os.environ.get("JWT_SECRET") or ""
        if not raw_key:
            key_file = self._fallback_dir / ".vault.key"
            if key_file.exists():
                raw_key = key_file.read_text(encoding="utf-8").strip()
            else:
                raw_key = secrets.token_urlsafe(32)
                key_file.write_text(raw_key, encoding="utf-8")
                try:
                    os.chmod(key_file, 0o600)
                except OSError:
                    pass
        self._master_secret = raw_key.encode("utf-8")

    def _target(self, user_id: str, account_id: str) -> str:
        safe_user = "".join(c for c in user_id if c.isalnum() or c in "-_")
        safe_acct = "".join(c for c in account_id if c.isalnum() or c in "-_")
        return f"{SERVICE_PREFIX}:{safe_user}:{safe_acct}"

    def _file_path(self, user_id: str, account_id: str) -> Path:
        digest = hashlib.sha256(self._target(user_id, account_id).encode("utf-8")).hexdigest()
        return self._fallback_dir / f"{digest}.vault"

    @property
    def backend_name(self) -> str:
        return "windows_credential_manager" if self._use_wincred else "encrypted_file_vault"

    def store_tokens(self, user_id: str, account_id: str, token_data: dict) -> None:
        if not user_id or not account_id:
            raise ValueError("user_id and account_id are required.")
        _reject_raw_password(token_data)
        encoded = json.dumps(token_data).encode("utf-8")

        if self._use_wincred:
            try:
                self._wincred_write(self._target(user_id, account_id), user_id, encoded)
                return
            except OSError:
                pass

        encrypted = _encrypt_blob(encoded, self._master_secret)
        path = self._file_path(user_id, account_id)
        fd, tmp_name = tempfile.mkstemp(dir=str(self._fallback_dir), suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                fh.write(encrypted)
            os.replace(tmp_name, path)
            try:
                os.chmod(path, 0o600)
            except OSError:
                pass
        finally:
            if os.path.exists(tmp_name):
                try:
                    os.remove(tmp_name)
                except OSError:
                    pass

    def load_tokens(self, user_id: str, account_id: str) -> Optional[dict]:
        if not user_id or not account_id:
            return None

        if self._use_wincred:
            try:
                blob = self._wincred_read(self._target(user_id, account_id))
                if blob is not None:
                    return json.loads(blob.decode("utf-8"))
            except OSError:
                pass

        path = self._file_path(user_id, account_id)
        if not path.exists():
            return None
        decrypted = _decrypt_blob(path.read_text(encoding="utf-8").strip(), self._master_secret)
        return json.loads(decrypted.decode("utf-8"))

    def delete_tokens(self, user_id: str, account_id: str) -> bool:
        removed = False
        if self._use_wincred:
            try:
                removed = self._wincred_delete(self._target(user_id, account_id)) or removed
            except OSError:
                pass
        path = self._file_path(user_id, account_id)
        if path.exists():
            path.unlink()
            removed = True
        return removed

    def _wincred_write(self, target: str, username: str, blob: bytes) -> None:
        advapi32 = ctypes.windll.advapi32
        buf = (ctypes.c_byte * len(blob)).from_buffer_copy(blob)
        cred = _CREDENTIALW()
        cred.Type = CRED_TYPE_GENERIC
        cred.TargetName = target
        cred.CredentialBlobSize = len(blob)
        cred.CredentialBlob = ctypes.cast(buf, ctypes.POINTER(ctypes.c_byte))
        cred.Persist = CRED_PERSIST_LOCAL_MACHINE
        cred.UserName = username
        ok = advapi32.CredWriteW(ctypes.byref(cred), 0)
        if not ok:
            raise OSError(f"CredWriteW failed with error {ctypes.GetLastError()}")

    def _wincred_read(self, target: str) -> Optional[bytes]:
        advapi32 = ctypes.windll.advapi32
        pcred = ctypes.POINTER(_CREDENTIALW)()
        ok = advapi32.CredReadW(target, CRED_TYPE_GENERIC, 0, ctypes.byref(pcred))
        if not ok:
            return None
        try:
            cred = pcred.contents
            size = cred.CredentialBlobSize
            return bytes(ctypes.string_at(cred.CredentialBlob, size))
        finally:
            advapi32.CredFree(pcred)

    def _wincred_delete(self, target: str) -> bool:
        advapi32 = ctypes.windll.advapi32
        return bool(advapi32.CredDeleteW(target, CRED_TYPE_GENERIC, 0))
