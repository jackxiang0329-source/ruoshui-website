import copy
import unittest

from local_publication_contract import validate


def fixture():
    common = {"State": {"Running": True}, "HostConfig": {
        "Privileged": False, "PublishAllPorts": False, "PortBindings": None},
        "NetworkSettings": {"Networks": {"resources": {"NetworkID": "resource-id"}}}}
    backend, frontend = copy.deepcopy(common), copy.deepcopy(common)
    backend["State"]["Health"] = {"Status": "healthy"}
    backend["HostConfig"].update(ReadonlyRootfs=True, CapDrop=["ALL"], CapAdd=None)
    backend["Mounts"] = [{"Type": "bind", "RW": False, "Destination": path}
                         for path in ("/app/texlive_server.py", "/texmf", "/release-texlive.txt")]
    frontend["HostConfig"]["PortBindings"] = {
        "80/tcp": [{"HostIp": "127.0.0.1", "HostPort": "4173"}]}
    frontend["NetworkSettings"]["Networks"]["default"] = {"NetworkID": "default-id"}
    return [backend, frontend]


class PublicationTopologyTests(unittest.TestCase):
    def test_valid(self):
        self.assertEqual(validate(fixture()), "resource-id")

    def test_reject_unsafe_topologies(self):
        changes = [
            lambda b, f: b["State"]["Health"].update(Status="starting"),
            lambda b, f: b["State"].update(Running=False),
            lambda b, f: b["HostConfig"].update(Privileged=True),
            lambda b, f: b["HostConfig"].update(ReadonlyRootfs=False),
            lambda b, f: b["HostConfig"].update(CapDrop=[]),
            lambda b, f: b["HostConfig"].update(CapAdd=["NET_ADMIN"]),
            lambda b, f: b["HostConfig"].update(PortBindings={"8070/tcp": [{}]}),
            lambda b, f: f["HostConfig"].update(PublishAllPorts=True),
            lambda b, f: f["HostConfig"]["PortBindings"]["80/tcp"][0].update(HostIp="0.0.0.0"),
            lambda b, f: b["Mounts"][0].update(RW=True),
            lambda b, f: b["Mounts"].append({"Type": "bind", "RW": False, "Destination": "/secret"}),
            lambda b, f: b["Mounts"][1].update(Type="volume"),
            lambda b, f: b["NetworkSettings"]["Networks"].update(default={"NetworkID": "other"}),
            lambda b, f: f["NetworkSettings"]["Networks"].pop("resources"),
            lambda b, f: f["NetworkSettings"]["Networks"]["resources"].update(NetworkID="other"),
        ]
        for i, change in enumerate(changes):
            with self.subTest(case=i):
                state = fixture()
                change(*state)
                with self.assertRaises(ValueError):
                    validate(state)


if __name__ == "__main__":
    unittest.main()
