"""Security, API, and data-parity tests for City Desk hardened server.py (v2.7.0)."""
from __future__ import annotations

import http.client
import json
import os
import socket
import sys
import threading
from pathlib import Path

SERVER_VERSION = "2.8.0"  # must match server.py VERSION (release pin)

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import server as cd_server  # noqa: E402


@pytest.fixture(scope="module")
def live_server():
    httpd = cd_server.run_server(host="127.0.0.1", port=0)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    yield port
    httpd.shutdown()
    httpd.server_close()


def raw_http(port: int, payload: bytes) -> tuple[int, dict[str, str], bytes]:
    with socket.create_connection(("127.0.0.1", port), timeout=5) as sock:
        sock.sendall(payload)
        chunks = []
        while True:
            data = sock.recv(65536)
            if not data:
                break
            chunks.append(data)
    raw = b"".join(chunks)
    head, _, body = raw.partition(b"\r\n\r\n")
    lines = head.decode("iso-8859-1").split("\r\n")
    status = int(lines[0].split(" ")[1])
    headers = {}
    for line in lines[1:]:
        if ":" in line:
            k, v = line.split(":", 1)
            headers[k.strip().lower()] = v.strip()
    return status, headers, body


def req(port: int, method: str, path: str, headers=None, body=None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    conn.request(method, path, body=body, headers=headers or {})
    resp = conn.getresponse()
    data = resp.read()
    hdrs = {k.lower(): v for k, v in resp.getheaders()}
    conn.close()
    return resp.status, hdrs, data


def test_path_traversal_blocked(live_server):
    for attack in (
        b"GET /../package.json HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
        b"GET /../server.py HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
        b"GET /%2e%2e/package.json HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
        b"GET /%252e%252e/build.js HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
    ):
        status, headers, body = raw_http(live_server, attack)
        assert status in (403, 404)
        assert b"city-desk" not in body or b"Forbidden" in body
        assert "application/json" in headers.get("content-type", "")


def test_symlink_escape_blocked(live_server):
    link = cd_server.SITE_DIR / "_escape_test_link"
    try:
        if link.exists() or link.is_symlink():
            link.unlink()
        link.symlink_to(ROOT / "package.json")
        status, headers, body = req(live_server, "GET", "/_escape_test_link")
        assert status == 403
        assert "application/json" in headers.get("content-type", "")
        assert b"Forbidden" in body
    finally:
        if link.is_symlink() or link.exists():
            link.unlink()


def test_host_header_allowlist(live_server):
    for bad_host in ("evil.example", "127.0.0.1.evil.example", "localhost:99999", "evil@127.0.0.1"):
        for method in ("GET", "HEAD", "POST", "OPTIONS"):
            status, headers, _ = req(
                live_server,
                method,
                "/health" if method != "POST" else "/api/synth",
                headers={"Host": bad_host},
            )
            assert status == 403, f"Expected 403 for {method} Host={bad_host}, got {status}"
            assert "application/json" in headers.get("content-type", "")


def test_origin_allowlist_and_vary(live_server):
    # Valid local origin allowed and echoed with Vary: Origin
    status, headers, _ = req(
        live_server,
        "OPTIONS",
        "/api/synth",
        headers={"Origin": "http://127.0.0.1:3000"},
    )
    assert status == 204
    assert headers.get("access-control-allow-origin") == "http://127.0.0.1:3000"
    assert headers.get("vary") == "Origin"

    # Spoofed suffix and foreign origins rejected with 403 JSON
    for bad_origin in (
        "http://127.0.0.1:8087.example.invalid",
        "https://evil.example",
        "http://localhost.evil.test",
    ):
        for method, path in (("OPTIONS", "/api/synth"), ("POST", "/api/synth"), ("GET", "/api/trades")):
            status, headers, _ = req(
                live_server,
                method,
                path,
                headers={"Origin": bad_origin, "Content-Type": "application/json"},
                body=b"{}" if method == "POST" else None,
            )
            assert status == 403, f"Expected 403 for {method} {path} Origin={bad_origin}, got {status}"
            assert headers.get("access-control-allow-origin") != "*"
            assert headers.get("vary") == "Origin"


def test_security_headers_and_head(live_server):
    for method in ("GET", "HEAD"):
        for path in ("/", "/health", "/terms", "/privacy", "/support"):
            status, headers, body = req(live_server, method, path)
            assert status == 200, f"{method} {path} returned {status}"
            assert headers.get("x-frame-options") == "SAMEORIGIN"
            assert headers.get("x-content-type-options") == "nosniff"
            assert headers.get("referrer-policy") == "strict-origin-when-cross-origin"
            assert "content-security-policy" in headers
            assert headers.get("vary") == "Origin"
            assert headers.get("access-control-allow-origin") != "*"
            if method == "HEAD":
                assert body == b""


def test_body_size_cap_and_json_validation(live_server):
    oversized = b'{"biz":"' + (b"A" * (cd_server.MAX_BODY_BYTES + 256)) + b'"}'
    status, headers, _ = req(
        live_server,
        "POST",
        "/api/synth",
        headers={"Content-Type": "application/json"},
        body=oversized,
    )
    assert status == 413
    assert "application/json" in headers.get("content-type", "")

    for bad_json in (b"{broken", b"[]", b"null", b"123", b'"text"'):
        status, headers, body = req(
            live_server,
            "POST",
            "/api/synth",
            headers={"Content-Type": "application/json"},
            body=bad_json,
        )
        assert status == 400, f"Expected 400 for {bad_json!r}, got {status}"
        assert "application/json" in headers.get("content-type", "")
        assert json.loads(body)["status"] == "error"


def test_unknown_api_returns_json_404(live_server):
    for method in ("GET", "POST"):
        status, headers, body = req(live_server, method, "/api/does-not-exist", body=b"{}" if method == "POST" else None)
        assert status == 404
        assert "application/json" in headers.get("content-type", "")
        assert json.loads(body)["status"] == "error"


def test_dynamic_catalog_parity_and_synth_encoding(live_server):
    offers_disk = json.loads((cd_server.SITE_DIR / "offers.json").read_text(encoding="utf-8"))
    services_disk = json.loads((cd_server.SITE_DIR / "api/services.json").read_text(encoding="utf-8"))

    status, _, body = req(live_server, "GET", "/health")
    assert status == 200
    health = json.loads(body)
    assert health["version"] == SERVER_VERSION
    assert health["trades_count"] == 20
    assert health["cities_count"] == 50
    assert health["total_pages"] == 1000

    _, _, t_body = req(live_server, "GET", "/api/trades")
    t_json = json.loads(t_body)
    assert t_json["count"] == 20
    assert [t["slug"] for t in t_json["trades"]] == [t["slug"] for t in services_disk["trades"]]
    assert [t["price"] for t in t_json["trades"]] == [t["agencyValueUSD"] for t in services_disk["trades"]]

    _, _, c_body = req(live_server, "GET", "/api/cities")
    c_json = json.loads(c_body)
    assert c_json["count"] == 50
    expected_cities = []
    for o in offers_disk:
        slug = o["path"].strip("/").split("/")[1]
        if slug not in expected_cities:
            expected_cities.append(slug)
    assert [c["slug"] for c in c_json["cities"]] == expected_cities

    # Synth includes {trade}, encodes query params, and has zero phone PII default
    status, _, s_body = req(
        live_server,
        "POST",
        "/api/synth",
        headers={"Content-Type": "application/json"},
        body=json.dumps({"trade": "dentists", "city": "norfolk-va", "biz": "Bay & Crown Dental"}).encode(),
    )
    assert status == 200
    s_json = json.loads(s_body)
    assert s_json["phone"] == ""
    assert "948" not in s_json["preview_url"]
    assert "/cities/norfolk-va/dentists/?" in s_json["preview_url"]
    assert "Bay+%26+Crown+Dental" in s_json["preview_url"]


def test_api_lead_validation_and_receipt(live_server):
    status, _, _ = req(
        live_server,
        "POST",
        "/api/lead",
        headers={"Content-Type": "application/json"},
        body=json.dumps({"form-name": "trade-lead-capture"}).encode(),
    )
    assert status == 400

    status, _, body = req(
        live_server,
        "POST",
        "/api/lead",
        headers={"Content-Type": "application/json"},
        body=json.dumps(
            {
                "form-name": "trade-lead-capture",
                "customer_name": "Jordan Tester",
                "customer_phone": "555-0100",
                "city": "Norfolk, VA",
                "trade": "Painters",
            }
        ).encode(),
    )
    assert status == 201
    receipt = json.loads(body)
    assert receipt["status"] == "ok"
    assert receipt["receipt_id"].startswith("cd-")
