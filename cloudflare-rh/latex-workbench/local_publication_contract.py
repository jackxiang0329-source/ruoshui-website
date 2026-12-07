"""Fail-closed checks of actual Docker publication topology; no Docker calls here."""
import json
import sys


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(containers):
    require(isinstance(containers, list) and len(containers) == 2,
            "Expected backend and frontend inspection")
    backend, frontend = containers
    for item in containers:
        require(item["State"]["Running"] is True, "Container is not running")
        require(item["HostConfig"]["Privileged"] is False, "Privileged container")
    require(backend["State"]["Health"]["Status"] == "healthy",
            "Resource service is not healthy")
    bconfig, fconfig = backend["HostConfig"], frontend["HostConfig"]
    require(bconfig["ReadonlyRootfs"] is True, "Writable backend root")
    require("ALL" in (bconfig.get("CapDrop") or []), "Backend capabilities not dropped")
    require(not bconfig.get("CapAdd"), "Unexpected backend capability")
    require(not bconfig.get("PortBindings"), "Backend must not publish host ports")
    require(fconfig.get("PortBindings") == {
        "80/tcp": [{"HostIp": "127.0.0.1", "HostPort": "4173"}]
    }, "Unexpected frontend port binding")
    require(not bconfig.get("PublishAllPorts") and not fconfig.get("PublishAllPorts"),
            "Unexpected automatic port publication")
    mounts = backend["Mounts"]
    required = {"/app/texlive_server.py", "/texmf", "/release-texlive.txt"}
    require(len(mounts) == len(required) and
            {m["Destination"] for m in mounts} == required and
            all(m["Type"] == "bind" and m["RW"] is False for m in mounts),
            "Backend must mount exactly the three expected read-only resources")
    bnet = backend["NetworkSettings"]["Networks"]
    fnet = frontend["NetworkSettings"]["Networks"]
    require(len(bnet) == 1, "Resource backend must have exactly one network")
    network = next(iter(bnet))
    require(bool(network) and network in fnet, "Same-origin proxy must share resource network")
    require(bnet[network]["NetworkID"] and
            bnet[network]["NetworkID"] == fnet[network]["NetworkID"],
            "Resource network identity mismatch")
    return bnet[network]["NetworkID"]


if __name__ == "__main__":
    try:
        print(validate(json.load(sys.stdin)))
    except (ValueError, TypeError, KeyError, AttributeError) as exc:
        raise SystemExit(f"Local publication topology rejected: {exc}")
