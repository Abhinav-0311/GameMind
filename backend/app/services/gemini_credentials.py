import re

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from app.config import settings
from app.models.user import User


MAX_GEMINI_KEY_LENGTH = 512
_GEMINI_KEY_PATTERN = re.compile(r"(?:[A-Za-z0-9_-]{20,160}|AQ\.[A-Za-z0-9_-]{17,509})")


def _cipher() -> Fernet:
    secret = settings.GEMINI_BYOK_ENCRYPTION_KEY
    if secret is not None:
        try:
            return Fernet(secret.get_secret_value().encode("ascii"))
        except ValueError:
            pass
    raise HTTPException(status_code=503, detail="Gemini key storage is unavailable.")


def store_gemini_key(user: User, supplied_key: str) -> None:
    key = supplied_key.strip()
    if not _GEMINI_KEY_PATTERN.fullmatch(key):
        raise HTTPException(
            status_code=422,
            detail="Paste the full API key copied from Google AI Studio, including its prefix.",
        )
    encoded = f"{user.id}:{key}".encode("ascii")
    user.gemini_key_ciphertext = _cipher().encrypt(encoded).decode("ascii")


def read_gemini_key(user: User) -> str:
    if not user.gemini_key_ciphertext:
        raise HTTPException(status_code=409, detail="Add your Gemini API key before requesting AI work.")
    try:
        plaintext = _cipher().decrypt(user.gemini_key_ciphertext.encode("ascii")).decode("ascii")
        owner, _, key = plaintext.partition(":")
        if owner != str(user.id) or not key:
            raise InvalidToken
    except (InvalidToken, UnicodeError):
        raise HTTPException(status_code=409, detail="Your Gemini key could not be read. Save it again.") from None
    return key
