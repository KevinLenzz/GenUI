"""Loopback-only raw HTTP proxy for the browser frontend.

The proxy is intentionally provider-agnostic: it forwards the incoming method,
headers, body, and streamed response to the absolute URL in the `url` query
parameter. All provider-specific paths and payloads are produced by the
frontend and passed through unchanged.
"""

from __future__ import annotations

import os
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

app = FastAPI(title="GenUI raw proxy", docs_url=None, redoc_url=None)

extra_origins = [
    origin.strip()
    for origin in os.getenv("GENUI_PROXY_ORIGINS", "").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=extra_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

REQUEST_SKIP_HEADERS = {
    "accept-encoding",
    "connection",
    "content-length",
    "cookie",
    "host",
    "keep-alive",
    "origin",
    "proxy-authenticate",
    "proxy-authorization",
    "referer",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
}

RESPONSE_SKIP_HEADERS = {
    "connection",
    "content-encoding",
    "content-length",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "set-cookie",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
}

TIMEOUT = httpx.Timeout(connect=30.0, read=120.0, write=30.0, pool=30.0)


def validate_target(raw_url: str) -> str:
    target = raw_url.strip()
    parts = urlsplit(target)
    if parts.scheme not in {"http", "https"} or not parts.netloc:
        raise HTTPException(status_code=400, detail="url must be an absolute http(s) URL")
    return target


@app.get("/health")
async def health() -> dict[str, bool]:
    return {"ok": True}


@app.api_route(
    "/proxy",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"],
)
async def proxy(
    request: Request,
    url: str = Query(..., description="Absolute upstream URL"),
) -> StreamingResponse:
    target = validate_target(url)
    headers = {
        name: value
        for name, value in request.headers.items()
        if name.lower() not in REQUEST_SKIP_HEADERS
    }
    body = await request.body()

    client = httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=False)
    upstream_request = client.build_request(
        method=request.method,
        url=target,
        headers=headers,
        content=body,
    )
    try:
        upstream = await client.send(upstream_request, stream=True)
    except httpx.RequestError as error:
        await client.aclose()
        raise HTTPException(status_code=502, detail=f"Upstream request failed: {error}") from error

    response_headers = {
        name: value
        for name, value in upstream.headers.items()
        if name.lower() not in RESPONSE_SKIP_HEADERS
    }

    async def stream_body():
        try:
            async for chunk in upstream.aiter_bytes():
                if chunk:
                    yield chunk
        finally:
            await upstream.aclose()
            await client.aclose()

    return StreamingResponse(
        stream_body(),
        status_code=upstream.status_code,
        headers=response_headers,
    )
