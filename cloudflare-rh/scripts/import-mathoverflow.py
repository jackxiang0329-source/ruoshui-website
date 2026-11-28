#!/usr/bin/env python3
"""Import a local, dated MathOverflow public data dump; no live status claims."""
import argparse
import hashlib
import json
import os
import re
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

EXCLUDED = {"soft-question","reference-request","big-list","career","teaching",
            "mathematics-education","terminology","history-overview","ho.history-overview",
            "advice","books","publishing","software","latex","recreational-mathematics"}
FIELDS = {"nt.":"Number Theory","ag.":"Algebraic Geometry","co.":"Combinatorics",
          "gr.":"Group Theory","at.":"General Topology","gt.":"General Topology",
          "gn.":"General Topology","dg.":"Geometry","sg.":"Geometry","fa.":"Analysis",
          "ca.":"Analysis","cv.":"Analysis","pr.":"Probability","lo.":"Set Theory",
          "ct.":"Algebra","rt.":"Algebra","ra.":"Algebra","ac.":"Algebra",
          "cc.":"Computer Science","ap.":"Analysis"}

def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as stream:
        for block in iter(lambda: stream.read(1024*1024), b""):
            h.update(block)
    return h.hexdigest()

def xml_rows(path):
    events = ET.iterparse(path, events=("start", "end"))
    _, root = next(events)
    for event, element in events:
        if event == "end" and element.tag == "row":
            yield dict(element.attrib)
            root.clear()

def convert(posts, users, snapshot):
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", snapshot):
        raise ValueError("Specify actual dump date YYYY-MM-DD")
    names = {x["Id"]: x.get("DisplayName", "") for x in xml_rows(users)}
    questions, best = {}, {}
    for x in xml_rows(posts):
        kind = x.get("PostTypeId")
        if kind == "2":
            parent = int(x["ParentId"])
            best[parent] = max(best.get(parent, -100000), int(x.get("Score", 0)))
        elif kind == "1":
            n = int(x["Id"])
            if n < 1 or n in questions:
                raise ValueError("Duplicate or invalid question ID")
            questions[n] = {k:x.get(k, "") for k in (
                "Title","Tags","Score","AcceptedAnswerId","ClosedDate","OwnerUserId",
                "OwnerDisplayName","ContentLicense","CreationDate")}
    rows = []
    for n, x in sorted(questions.items()):
        score = int(x["Score"] or 0)
        tags = re.findall(r"<([^<>]+)>", x["Tags"]) or [t for t in x["Tags"].split("|") if t]
        if score < 2 or x["AcceptedAnswerId"] or x["ClosedDate"] or best.get(n,-100000) >= min(score,3):
            continue
        if not tags or EXCLUDED.intersection(tags):
            continue
        title = x["Title"].strip()
        author = x["OwnerDisplayName"] or names.get(x["OwnerUserId"], "")
        license = x["ContentLicense"].strip()
        if not title or not author or license not in {"CC BY-SA 2.5","CC BY-SA 3.0","CC BY-SA 4.0"}:
            continue
        fields = sorted({field for tag in tags for prefix,field in FIELDS.items() if tag.startswith(prefix)})
        rows.append({"id":f"source-mo-{n}","number":n,"title":title,"titleZh":title,
                     "source":"MathOverflow","fields":fields,"tags":tags,
                     "url":f"https://mathoverflow.net/questions/{n}","locator":str(n),
                     "license":license,"attribution":author,
                     "authorUrl":f"https://mathoverflow.net/users/{x['OwnerUserId']}" if x["OwnerUserId"].isdigit() else None,
                     "snapshot":snapshot,"reviewStatus":"candidate-unreviewed"})
    return {"schema":1,"source":"MathOverflow data dump","snapshot":snapshot,
            "inputSha256":{"posts":digest(posts),"users":digest(users)},
            "total":len(rows),"rows":rows,"selection":"Candidate questions without accepted answer in the dated dump; not a mathematical unsolved status. Titles only, no bodies.",
            "collections":[{"title":"MathOverflow","name":"数学研究问答","url":"https://mathoverflow.net/",
                            "mode":"固定快照候选目录","note":"题名、出处与许可；未逐题核实未解状态。"}]}

def self_test():
    with tempfile.TemporaryDirectory() as tmp:
        p,u=Path(tmp)/"Posts.xml",Path(tmp)/"Users.xml"
        u.write_text('<users><row Id="9" DisplayName="Example Author"/></users>',encoding="utf-8")
        p.write_text('<posts><row Id="1" PostTypeId="1" Score="4" Title="A research question" Tags="&lt;nt.number-theory&gt;" OwnerUserId="9" ContentLicense="CC BY-SA 4.0"/><row Id="2" PostTypeId="1" Score="4" Title="Accepted" Tags="&lt;nt.number-theory&gt;" OwnerUserId="9" AcceptedAnswerId="8" ContentLicense="CC BY-SA 4.0"/><row Id="3" PostTypeId="1" Score="2" Title="Answered" Tags="&lt;nt.number-theory&gt;" OwnerUserId="9" ContentLicense="CC BY-SA 4.0"/><row Id="8" PostTypeId="2" ParentId="3" Score="2"/></posts>',encoding="utf-8")
        d=convert(p,u,"2026-01-01")
        assert d["total"]==1 and d["rows"][0]["id"]=="source-mo-1"
        assert d["rows"][0]["attribution"]=="Example Author"
        assert d["rows"][0]["fields"]==["Number Theory"]
        assert "solved" not in d["rows"][0] and "body" not in d["rows"][0]
    print("MathOverflow dated-dump selection and attribution checks passed")

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--self-test",action="store_true")
    parser.add_argument("--posts")
    parser.add_argument("--users")
    parser.add_argument("--snapshot")
    parser.add_argument("--output")
    a=parser.parse_args()
    if a.self_test:
        self_test()
    else:
        if not all((a.posts,a.users,a.snapshot,a.output)):
            parser.error("Specify posts, users, snapshot and output")
        d=convert(a.posts,a.users,a.snapshot)
        if not d["total"]:
            raise ValueError("No eligible questions")
        out=Path(a.output)
        out.parent.mkdir(parents=True,exist_ok=True)
        temp=out.with_suffix(".tmp")
        temp.write_text(json.dumps(d,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
        os.replace(temp,out)
        print(json.dumps({"candidateRows":d["total"],"snapshot":a.snapshot}))
