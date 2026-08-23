"""Feed URL validation guard — blocks SSRF and local-file reads via feedparser.

Place at: backend/app/services/feed_url_guard.py
"""

from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urlparse

_ALLOWED_SCHEMES = {"http", "https"}


class UnsafeFeedURLError(ValueError):
    """Raised when a content-source URL is not safe to fetch."""


def validate_feed_url(raw_url: str) -> str:
    """Return the URL if it is a public http(s) endpoint, else raise.

    Blocks: file://, ftp://, data:, bare paths, localhost, RFC1918 ranges,
    link-local (169.254.169.254 cloud metadata), loopback, and multicast.
    """
    if not raw_url or not raw_url.strip():
        raise UnsafeFeedURLError("Feed URL must not be empty")

    parsed = urlparse(raw_url.strip())

    if parsed.scheme.lower() not in _ALLOWED_SCHEMES:
        raise UnsafeFeedURLError(
            f"Feed URL scheme must be http or https, got '{parsed.scheme or 'none'}'"
        )

    host = parsed.hostname
    if not host:
        raise UnsafeFeedURLError("Feed URL must include a hostname")

    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror as exc:
        raise UnsafeFeedURLError(f"Feed URL host does not resolve: {host}") from exc

    for info in infos:
        address = ipaddress.ip_address(info[4][0])
        if (
            address.is_private
            or address.is_loopback
            or address.is_link_local
            or address.is_reserved
            or address.is_multicast
            or address.is_unspecified
        ):
            raise UnsafeFeedURLError(
                f"Feed URL resolves to a non-public address ({address}); refusing to fetch"
            )

    return raw_url.strip()
