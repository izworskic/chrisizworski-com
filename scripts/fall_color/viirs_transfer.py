"""Bounded NASA LANCE downloads with a scoped cookie jar and sanitized receipts."""
import argparse
import hashlib
import http.cookiejar
import json
import os
from pathlib import Path
import urllib.error
import urllib.parse
import urllib.request

DATA_HOSTS = {"nrt3.modaps.eosdis.nasa.gov", "nrt4.modaps.eosdis.nasa.gov", "ladsweb.modaps.eosdis.nasa.gov"}
AUTH_HOST = "urs.earthdata.nasa.gov"
REDIRECTS = {301, 302, 303, 307, 308}
HDF5 = b"\x89HDF\r\n\x1a\n"
MAX_BYTES = 160 * 1024 * 1024

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def host_for(url):
    p = urllib.parse.urlsplit(url)
    if (p.scheme != "https" or p.hostname not in DATA_HOSTS | {AUTH_HOST}
            or p.port not in (None, 443) or p.username or p.password):
        raise ValueError("unapproved destination")
    return p.hostname

def transfer(url, output, token, probe=False):
    if host_for(url) not in DATA_HOSTS:
        raise ValueError("initial destination must be approved NASA archive")
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    trace = []
    limit = 65536 if probe else MAX_BYTES
    for _ in range(8):
        try:
            host = host_for(url)
        except ValueError:
            return {"status":"REDIRECT_BLOCKED","trace":trace}
        headers = {"User-Agent":"fall-color-source-qualification/1"}
        # Do not forward the bearer across origins to the interactive login server.
        # It is reapplied only when a request returns to an approved LANCE data host.
        if host in DATA_HOSTS:
            headers["Authorization"] = "Bearer " + token
        try:
            response = opener.open(urllib.request.Request(url, headers=headers), timeout=30)
        except urllib.error.HTTPError as e:
            response = e
        except (OSError, urllib.error.URLError):
            return {"status":"TRANSPORT_FAILURE","trace":trace}
        with response:
            status = response.getcode()
            trace.append({"host":host,"http":status})
            if status in REDIRECTS:
                target = response.headers.get("Location")
                if not target:
                    return {"status":"REDIRECT_MISSING_LOCATION","trace":trace}
                url = urllib.parse.urljoin(url,target)
                continue
            if host == AUTH_HOST:
                return {"status":"EARTHDATA_LOGIN_REQUIRED","http":status,"trace":trace}
            if status != 200:
                return {"status":"DOWNLOAD_HTTP_ERROR","http":status,"trace":trace}
            length = response.headers.get("Content-Length")
            if length is not None and (not length.isdigit() or int(length) > limit):
                return {"status":"SIZE_LIMIT","trace":trace}
            prefix = response.read(8)
            if not probe and prefix != HDF5:
                return {"status":"INVALID_HDF5_SIGNATURE","trace":trace}
            if probe:
                # README is only a transport probe, not proof of granule authorization.
                return {"status":"PROBE_RESPONSE","http":status,"trace":trace}
            temp = output.with_name(output.name + ".partial")
            created = False
            try:
                h = hashlib.sha256()
                count = len(prefix)
                with temp.open("xb") as f:
                    created = True
                    f.write(prefix); h.update(prefix)
                    while chunk := response.read(1024*1024):
                        count += len(chunk)
                        if count > limit:
                            return {"status":"SIZE_LIMIT","trace":trace}
                        f.write(chunk); h.update(chunk)
                    f.flush(); os.fsync(f.fileno())
                if length is not None and count != int(length):
                    return {"status":"TRUNCATED_TRANSFER","trace":trace}
                os.link(temp,output)
                from datetime import datetime, timezone
                return {"status":"BYTES_RETRIEVED","filename":output.name,"bytes":count,"sha256":h.hexdigest(),"retrievedAt":datetime.now(timezone.utc).isoformat(),"etag":response.headers.get("ETag"),"pixelEvidence":False,"trace":trace}
            finally:
                if created:
                    temp.unlink(missing_ok=True)
    return {"status":"REDIRECT_LIMIT","trace":trace}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("url"); p.add_argument("output",type=Path)
    p.add_argument("--probe",action="store_true")
    a=p.parse_args()
    token=os.environ.get("EARTHDATA_TOKEN","").strip()
    if not token:
        print(json.dumps({"status":"TOKEN_UNAVAILABLE"})); return
    try:
        result=transfer(a.url,a.output,token,a.probe)
    except Exception:
        # Never expose URLs containing OAuth query parameters, tokens, or raw exception text.
        result={"status":"TRANSFER_OR_LOCAL_FAILURE"}
    print(json.dumps(result,allow_nan=False))

if __name__=="__main__":
    main()
