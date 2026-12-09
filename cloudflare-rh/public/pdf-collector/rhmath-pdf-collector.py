#!/usr/bin/env python3
"""RHMath 本机 PDF 采集器。仅扫描用户指定的同源公开网页。Python 3.10+。"""
import argparse
import csv
import hashlib
import json
import os
import queue
import shutil
import sys
import re
import tempfile
import threading
import time
from collections import deque
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from http.client import IncompleteRead, RemoteDisconnected
from email.utils import parsedate_to_datetime
from urllib.parse import urljoin, urlsplit, urldefrag, unquote
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.robotparser import RobotFileParser

AGENT = "RHMath-PDFCollector"
PAGE_LIMIT = 100
PDF_LIMIT = 500
MAX_PAGE = 3 * 1024**2
MAX_PDF = 100 * 1024**2
MAX_TOTAL = 2 * 1024**3

def clean(text, fallback="未命名"):
    text = re.sub(r'[\x00-\x1f<>:"/\\|?*]', " ", str(text or ""))
    text = re.sub(r"\s+", " ", text).strip(" .")[:100].rstrip(" .")
    if not text:
        text = fallback
    if re.match(r"(?i)^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)", text):
        text = "_" + text
    return text

def origin(url):
    p = urlsplit(url)
    if p.scheme not in ("http", "https") or not p.hostname or p.username or p.password:
        raise ValueError("仅支持不含凭据的 HTTP(S) URL")
    return (p.scheme, p.hostname.lower(), p.port or (443 if p.scheme == "https" else 80))

def same_link(base, href, scope):
    try:
        url = urldefrag(urljoin(base, href))[0]
        return url if origin(url) == scope and len(url) <= 4096 else None
    except (ValueError, UnicodeError):
        return None

class SameOriginRedirect(HTTPRedirectHandler):
    def __init__(self, scope):
        self.scope = scope
        self.robots = None
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if origin(newurl) != self.scope:
            raise ValueError("跳过跨站重定向")
        if self.robots is not None and not self.robots.can_fetch(AGENT, newurl):
            raise ValueError("跳过 robots.txt 禁止的重定向")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

class Links(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []
        self.heading = ""
        self.title = ""
        self.current = None
        self.in_heading = self.in_title = False
        self.parts = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("h1","h2","h3","h4"):
            self.in_heading = True
            self.heading = ""
        if tag == "title":
            self.in_title = True
        if tag == "a" and attrs.get("href"):
            self.current = (attrs["href"], self.heading)
            self.parts = []
        if tag in ("iframe","embed","object"):
            href = attrs.get("src") or attrs.get("data")
            if href:
                self.links.append((href, attrs.get("title",""), self.heading))
    def handle_data(self, data):
        if self.in_heading:
            self.heading = (self.heading + data)[:300]
        if self.in_title:
            self.title = (self.title + data)[:300]
        if self.current:
            self.parts.append(data[:300])
    def handle_endtag(self, tag):
        if tag in ("h1","h2","h3","h4"):
            self.in_heading = False
        if tag == "title":
            self.in_title = False
        if tag == "a" and self.current:
            href, heading = self.current
            self.links.append((href, " ".join(self.parts)[:300], heading))
            self.current = None

def pdf_hint(url, text):
    return urlsplit(url).path.lower().endswith(".pdf") or bool(re.search(r"\bpdf\b|下载|download", text, re.I))

def load_category_rules(output):
    path = Path(output).expanduser().resolve() / "RHMath-PDF-分类规则.json"
    if not path.exists():
        return []
    if path.is_symlink() or path.stat().st_size > 64 * 1024:
        raise ValueError("分类规则文件不安全或超出 64 KiB")
    rules = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(rules, list) or len(rules) > 50:
        raise ValueError("分类规则须为列表，最多 50 条")
    result = []
    for rule in rules:
        if not isinstance(rule, dict) or set(rule) != {"category", "keywords"}:
            raise ValueError("分类规则仅允许 category 和 keywords")
        category, keywords = rule["category"], rule["keywords"]
        if not isinstance(category, str) or not 1 <= len(category) <= 60 or clean(category) != category:
            raise ValueError("分类目录名称不合法")
        if not isinstance(keywords, list) or not 1 <= len(keywords) <= 30 or any(not isinstance(k, str) or not 1 <= len(k.strip()) <= 80 for k in keywords):
            raise ValueError("每条规则应提供 1–30 个非空关键词")
        result.append((category, tuple(k.strip().casefold() for k in keywords)))
    return result

def classify(title, section, text="", rules=()):
    source = " ".join((title, section, text[:4000]))
    categories = (
        ("数学竞赛", r"数学竞赛|math(?:ematics)? competition|olympiad"),
        ("数学分析", r"数学分析|实分析|实变函数|复变函数|real analysis|complex analysis"),
        ("高等代数", r"高等代数|线性代数|linear algebra"),
        ("高等数学", r"高等数学|微积分|calculus"),
        ("概率统计", r"概率论|数理统计|probability|statistics"),
        ("数论", r"数论|number theory"),
        ("泛函分析", r"泛函分析|functional analysis"),
        ("物理", r"物理|physics"), ("化学", r"化学|chemistry"),
        ("计算机", r"计算机|computer science"),
    )
    category = next((name for name, keywords in rules if any(keyword in source.casefold() for keyword in keywords)), None)
    category = category or next((name for name, pattern in categories if re.search(pattern, source, re.I)), None)
    category = category or (clean(section) if section.strip() else "待分类资料")
    year = re.search(r"(?<!\d)(19\d{2}|20\d{2})(?!\d)", title + " " + section)
    return [category] + ([year.group() + "年"] if year else [])

def useful_title(value):
    value = clean(value, "")
    return value if value and not re.fullmatch(r"(?:\d+|pdf|download|下载|附件|file|document|untitled)(?:\.pdf)?", value, re.I) else ""

def extract_doi(text):
    match = re.search(r"\b10\.\d{4,9}/[-._;()/:A-Z0-9]+", text, re.I)
    return match.group().rstrip(".,;:")[:300] if match else ""

def document_type(title, section):
    source = title + " " + section
    for name, pattern in (
        ("试题及解析", r"试题及(?:解答|答案|解析)|试卷及(?:答案|解析)|exam.*solutions"),
        ("试题", r"试题|试卷|真题|exam(?:ination)?|contest problems"),
        ("答案解析", r"答案|解答|解析|solutions"),
        ("讲义", r"讲义|lecture notes|课程笔记"),
        ("教材", r"教材|教科书|textbook"),
        ("论文", r"论文|preprint|research paper|journal article"),
        ("习题", r"习题|练习|exercises"),
    ):
        if re.search(pattern, source, re.I):
            return name
    return "其他资料"

def file_details(path, link, url, filename):
    title, text = "", ""
    meta = dict(author="", doi_candidate="", pages=None, extraction="unavailable", year_candidate="")
    # 可选本地 PDF 内容识别；无依赖也可以按网页和原名工作。
    try:
        if path.stat().st_size > 25 * 1024**2:
            raise ValueError("超出可选文本提取大小")
        from pypdf import PdfReader
        reader = PdfReader(str(path), strict=False)
        if reader.is_encrypted:
            meta["extraction"] = "encrypted"
        else:
            props = reader.metadata or {}
            title = useful_title(props.get("/Title", ""))
            meta["author"] = str(props.get("/Author") or "").strip()[:300]
            meta["pages"] = len(reader.pages)
            chunks = []
            for page in reader.pages[:min(3, len(reader.pages))]:
                chunks.append((page.extract_text() or "")[:4000])
            text = "\n".join(chunks)[:12000]
            meta["extraction"] = "text" if len(text.strip()) >= 30 else "needs_ocr"
            meta["doi_candidate"] = extract_doi(" ".join((str(props.get("/Subject") or ""), str(props.get("/Keywords") or ""), text)))
    except ImportError:
        meta["extraction"] = "dependency_missing"
    except Exception:
        meta["extraction"] = "unavailable"
    name = unquote(filename or urlsplit(url).path.rsplit("/", 1)[-1])
    name = re.sub(r"\.pdf$", "", name, flags=re.I)
    link = re.sub(r"\.pdf$", "", link.strip(), flags=re.I)
    title = title or useful_title(link) or useful_title(name) or clean(name)
    year = re.search(r"(?<!\d)(19\d{2}|20\d{2})(?!\d)", title + " " + link)
    meta["year_candidate"] = year.group() if year else ""
    # 摘要只保存在本机台账；不是完整正文，不上传。
    meta["text_excerpt"] = text[:2000]
    return title, text, meta

def append_record(path, record):
    with path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(record, ensure_ascii=False) + "\n")

def load_records(path, root):
    hashes = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            try:
                row = json.loads(line)
                target = (root / row["path"]).resolve()
                if target.is_relative_to(root) and target.is_file():
                    hashes[row["sha256"]] = target
            except (ValueError, KeyError, TypeError, OSError):
                continue
    return hashes

def csv_safe(value):
    # 避免 Excel 把来源站点提供的标题等内容解释为公式。
    text = str(value if value is not None else "")
    return "'" + text if text.lstrip().startswith(("=", "+", "-", "@")) or text.startswith(("\t", "\r", "\n")) else text

def catalog_rows(output):
    base = Path(output).expanduser().resolve()
    rows = {}
    for manifest in sorted(base.glob("*/RHMath-PDF-采集记录.jsonl")):
        root = manifest.parent.resolve()
        if not root.is_relative_to(base) or manifest.is_symlink():
            continue
        for url, (row, target) in load_url_records(manifest, root).items():
            if url != (row.get("requested_url") or row.get("url")):
                continue
            rows[(root.name, url)] = dict(
                website=root.name, title=row.get("title"), source=row.get("source"),
                url=url, final_url=row.get("url"), path=target.relative_to(base).as_posix(),
                sha256=row.get("sha256"), size=row.get("size"),
                author=row.get("author"), doi_candidate=row.get("doi_candidate"),
                year_candidate=row.get("year_candidate"), pages=row.get("pages"),
                category=row.get("category") or (target.relative_to(root).parts[0] if len(target.relative_to(root).parts) > 1 else ""),
                document_type=row.get("document_type"), extraction=row.get("extraction"),
                text_excerpt=row.get("text_excerpt"))
    return list(rows.values())

def search_catalog(output, query="", category="", limit=200):
    terms = query.casefold().split()[:12]
    fields = ("website", "title", "author", "doi_candidate", "year_candidate", "category", "document_type", "text_excerpt", "path")
    result = []
    for row in catalog_rows(output):
        if category and category.casefold() != str(row.get("category") or "").casefold():
            continue
        text = " ".join(str(row.get(field) or "") for field in fields).casefold()
        if all(term in text for term in terms):
            result.append(row)
            if len(result) >= max(1, min(limit, 1000)):
                break
    return result

def export_catalog(output):
    base = Path(output).expanduser().resolve()
    base.mkdir(parents=True, exist_ok=True)
    rows = catalog_rows(base)
    fields = ("website", "title", "author", "doi_candidate", "year_candidate", "pages", "category", "document_type", "extraction", "source", "url", "final_url", "path", "sha256", "size")
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8-sig", newline="", dir=base, prefix=".rhmath-csv-", delete=False) as handle:
        temp = Path(handle.name)
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writerow(dict(zip(fields, ("网站", "标题", "作者（元数据）", "DOI 候选", "年份候选", "页数", "分类", "资料类型", "提取状态", "来源页面", "请求地址", "最终地址", "相对路径", "SHA-256", "字节数"))))
        for row in rows:
            writer.writerow({key: csv_safe(row.get(key)) for key in fields})
    target = base / "RHMath-PDF-资料目录.csv"
    try:
        if target.is_symlink():
            raise ValueError("不允许覆盖符号链接")
        os.replace(temp, target)
    finally:
        temp.unlink(missing_ok=True)
    return target, len(rows)

def verified_handoff_rows(output, rows):
    """Verify the original bytes once for each selected record, within the read budget."""
    base = Path(output).expanduser().resolve()
    if not 1 <= len(rows) <= 100:
        raise ValueError("请选择 1–100 条 PDF 记录")
    files = {}
    total = 0
    for row in rows:
        path = (base / row["path"]).resolve()
        name = path.name
        if not path.is_relative_to(base) or not path.is_file() or path.suffix.lower() != ".pdf":
            raise ValueError("原件不存在或超出保存目录")
        if (name != name.strip() or len(name.encode("utf-16-le")) // 2 > 180
                or re.search(r"[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069/\\]", name)):
            raise ValueError("文件名不符合项目登记约束")
        size = path.stat().st_size
        sha = row.get("sha256")
        if not 0 < size <= 25 * 1024**2 or type(row.get("size")) is not int or row["size"] != size:
            raise ValueError("原件长度已变化或超过单份 25 MiB 限制")
        if not isinstance(sha, str) or not re.fullmatch(r"[a-f0-9]{64}", sha):
            raise ValueError("台账摘要无效")
        total += size
        if total > 128 * 1024**2:
            raise ValueError("交接原件累计超过 128 MiB，请分批选择")
        with path.open("rb") as handle:
            if b"%PDF-" not in handle.read(1024):
                raise ValueError("原件缺少 PDF 标识")
        if digest_file(path) != sha:
            raise ValueError("原件摘要已变化，请重新采集或核验")
        if sha in files:
            if files[sha][0]["bytes"] != size:
                raise ValueError("同摘要长度冲突")
            continue
        files[sha] = (dict(sha256=sha, name=name, bytes=size), row)
    return list(files.values())

def write_handoff(destination, payload, count, limit):
    raw = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
    if len(raw) > limit:
        raise ValueError("交接清单超过大小限制")
    target = Path(destination).expanduser()
    # Exclusive creation: never overwrite an existing file or link.
    with target.open("xb") as handle:
        handle.write(raw)
    return target, count

def export_project_handoff(output, rows, destination):
    files = [ref for ref, _ in verified_handoff_rows(output, rows)]
    return write_handoff(destination, dict(schema="rhmath-pdf-project-handoff/1", files=files), len(files), 128 * 1024)

def export_literature_candidates(output, rows, destination):
    """Transfer explicitly selected metadata candidates, not verified bibliographic facts."""
    def field(value, limit):
        text = re.sub(r"[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]", " ", str(value or ""))
        text = " ".join(text.split())
        # Cap UTF-16 code units for the receiving JavaScript validator.
        return text.encode("utf-16-le")[:limit*2].decode("utf-16-le", errors="ignore").strip()
    records = []
    for ref, row in verified_handoff_rows(output, rows):
        doi = field(row.get("doi_candidate"), 300)
        if not re.fullmatch(r"10\.\d{4,9}/\S+", doi, re.I):
            doi = ""
        year = field(row.get("year_candidate"), 4)
        if not re.fullmatch(r"(?:19|20)\d{2}", year):
            year = ""
        records.append(dict(title=field(row.get("title"), 1000) or ref["name"],
                            sha256=ref["sha256"], authorCandidate=field(row.get("author"), 300),
                            doiCandidate=doi, yearCandidate=int(year) if year else None))
    return write_handoff(destination, dict(schema="rhmath-pdf-literature-candidates/1", records=records), len(records), 1_000_000)

def load_url_records(path, root):
    records = {}
    if path.exists():
        with path.open(encoding="utf-8") as handle:
            for line in handle:
                try:
                    row = json.loads(line)
                    target = (root / row["path"]).resolve()
                    if target.is_relative_to(root) and target.is_file():
                        for url in (row.get("url"), row.get("requested_url")):
                            if url:
                                records[url] = (row, target)
                except (ValueError, KeyError, TypeError, OSError):
                    continue
    return records

def transient(exc):
    if isinstance(exc, HTTPError):
        return exc.code in (408, 425, 429, 500, 502, 503, 504)
    return isinstance(exc, (URLError, TimeoutError, ConnectionError, IncompleteRead, RemoteDisconnected))

def retry_wait(exc, attempt, minimum):
    seconds = max(minimum, 2 ** attempt)
    if isinstance(exc, HTTPError):
        value = exc.headers.get("Retry-After", "")
        try:
            wait = float(value)
        except (ValueError, TypeError):
            try:
                wait = parsedate_to_datetime(value).timestamp() - time.time()
            except (ValueError, TypeError, OverflowError, AttributeError):
                wait = 0
        seconds = max(seconds, wait)
    return seconds

def digest_file(path):
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024**2), b""):
            digest.update(chunk)
    return digest.hexdigest()

def strong_etag(value):
    return isinstance(value, str) and bool(re.fullmatch(r'"[^"\r\n]*"', value))

def checkpoint_path(root, url):
    return root / (".rhmath-resume-" + hashlib.sha256(url.encode()).hexdigest() + ".json")

def read_checkpoint(root, url):
    meta = checkpoint_path(root, url)
    try:
        if meta.is_symlink() or meta.stat().st_size > 8192:
            return None
        row = json.loads(meta.read_text(encoding="utf-8"))
        name = row["file"]
        if not re.fullmatch(r"rhmath-part-[a-zA-Z0-9_]+\.part", name):
            return None
        part = root / name
        if part.is_symlink() or not part.is_file() or part.resolve().parent != root:
            return None
        size, total = row["size"], row["total"]
        if not (type(size) is int and type(total) is int and 0 < size < total <= MAX_PDF):
            return None
        if row["url"] != url or not strong_etag(row["etag"]) or part.stat().st_size != size or digest_file(part) != row["sha256"]:
            return None
        with part.open("rb") as handle:
            if b"%PDF-" not in handle.read(1024):
                return None
        return row, part
    except (OSError, ValueError, TypeError, KeyError):
        return None

def clear_checkpoint(root, url, saved):
    if saved:
        meta = checkpoint_path(root, url)
        try:
            current = json.loads(meta.read_text(encoding="utf-8"))
            if current.get("file") == saved[1].name:
                meta.unlink(missing_ok=True)
                saved[1].unlink(missing_ok=True)
        except (OSError, ValueError, AttributeError):
            pass

def save_checkpoint(root, url, part, etag, total, old):
    size = part.stat().st_size
    if not strong_etag(etag) or not 0 < size < total <= MAX_PDF:
        return False
    row = dict(url=url, file=part.name, size=size, total=total, etag=etag, sha256=digest_file(part))
    meta = checkpoint_path(root, url)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=root, delete=False) as handle:
        temp = Path(handle.name)
        json.dump(row, handle, ensure_ascii=False)
    try:
        os.replace(temp, meta)
    finally:
        temp.unlink(missing_ok=True)
    if old and old[1] != part:
        old[1].unlink(missing_ok=True)
    return True

def valid_range(response, saved, url):
    row, _ = saved
    match = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", response.headers.get("Content-Range", ""))
    return (response.geturl() == url and response.status == 206 and
            response.headers.get("ETag") == row["etag"] and match is not None and
            tuple(map(int, match.groups())) == (row["size"], row["total"] - 1, row["total"]) and
            response.headers.get("Content-Encoding", "identity").lower() == "identity")

MAX_BATCH = 20
MAX_DYNAMIC_PAGES = 10

def parse_urls(text):
    result = []
    for line in text.splitlines():
        url = urldefrag(line.strip())[0]
        if not url or url in result:
            continue
        origin(url)
        if len(url) > 4096:
            raise ValueError("网址长度超限")
        result.append(url)
        if len(result) > MAX_BATCH:
            raise ValueError("每批最多 20 个网址")
    if not result:
        raise ValueError("请输入至少一个 HTTP(S) 网址")
    return result

def render_links(url, scope, robots, delay, stop):
    """可选隔离浏览器：仅 GET 同源且 robots 允许的资源，不复用个人登录。"""
    from playwright.sync_api import sync_playwright
    if not 0.5 <= delay <= 5:
        raise ValueError("网站要求的间隔不适合动态渲染")
    requests = 0
    last = time.monotonic()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        try:
            context = browser.new_context(user_agent=AGENT, accept_downloads=False, service_workers="block")
            page = context.new_page()
            def guard(route):
                nonlocal requests, last
                req = route.request
                # 页面图片、视频、字体不参与资源链接发现。
                if (stop.is_set() or requests >= 40 or req.method != "GET" or
                    req.resource_type not in ("document", "script", "xhr", "fetch") or
                    not same_link(url, req.url, scope) or not robots.can_fetch(AGENT, req.url)):
                    route.abort()
                    return
                if stop.wait(max(0, delay - (time.monotonic() - last))):
                    route.abort()
                    return
                requests += 1
                last = time.monotonic()
                # 禁止自动跟随重定向；静态扫描已单独核验重定向。
                try:
                    response = route.fetch(max_redirects=0, timeout=5000)
                    if 300 <= response.status < 400:
                        route.abort()
                        return
                    length = response.headers.get("content-length", "")
                    if length.isdigit() and int(length) > MAX_PAGE:
                        route.abort()
                        return
                    body = response.body()
                    if len(body) > MAX_PAGE:
                        route.abort()
                        return
                    route.fulfill(response=response, body=body)
                except Exception:
                    route.abort()
            context.route("**/*", guard)
            # 不允许页面通过 WebSocket 开启额外采集连接。
            if not hasattr(context, "route_web_socket"):
                raise ValueError("动态采集需要支持 WebSocket 路由的 Playwright")
            context.route_web_socket("**/*", lambda ws: ws.close())
            page.on("popup", lambda popup: popup.close())
            page.goto(url, wait_until="domcontentloaded", timeout=15000)
            if not stop.is_set():
                page.wait_for_timeout(1200)
            if not same_link(url, page.url, scope) or not robots.can_fetch(AGENT, page.url):
                raise ValueError("动态页面已离开授权范围")
            # 不提取页面脚本或浏览器凭据，仅返回链接及标题。
            rows = page.locator("a[href],iframe[src],embed[src],object[data]").evaluate_all(
                """nodes => nodes.slice(0, 2000).map(n => [
                    (n.href || n.src || n.data || '').slice(0,4096),
                    (n.innerText || n.title || '').slice(0,300),
                    (n.closest('section,article')?.querySelector('h1,h2,h3,h4')?.textContent || document.title || '').slice(0,300)
                ])""")
            return [(href, label, heading) for href, label, heading in rows if href]
        finally:
            browser.close()

def collect_batch(urls, output, depth=1, stop=None, emit=print, dynamic=False):
    addresses = parse_urls("\n".join(urls))
    stop = stop or threading.Event()
    reports = []
    for index, address in enumerate(addresses, 1):
        if stop.is_set():
            break
        emit("任务 " + str(index) + "/" + str(len(addresses)) + "：" + address)
        try:
            result = collect(address, output, depth, stop, emit, dynamic=dynamic)
            reports.append(dict(url=address, status="cancelled" if stop.is_set() else "finished", stats=result))
        except Exception as error:
            emit("任务失败：" + clean(str(error)))
            reports.append(dict(url=address, status="failed", error=str(error)))
    for address in addresses[len(reports):]:
        reports.append(dict(url=address, status="not_started"))
    base = Path(output).expanduser().resolve()
    base.mkdir(parents=True, exist_ok=True)
    # 采用独占创建的唯一报告文件，不覆盖先前任务。
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=base, prefix="RHMath-批次报告-", suffix=".json", delete=False) as handle:
        json.dump(dict(version=1, created_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), tasks=reports), handle, ensure_ascii=False, indent=2)
        report_path = handle.name
    emit("批次结束，报告已保存：" + str(report_path))
    return reports

def collect(start, output, depth=1, stop=None, emit=print, dynamic=False):
    if not 0 <= depth <= 3:
        raise ValueError("扫描深度须为 0–3")
    stop = stop or threading.Event()
    scope = origin(start)
    start = urldefrag(start)[0]
    base = Path(output).expanduser().resolve()
    rules = load_category_rules(base)
    root = (base / clean(scope[1])).resolve()
    if not root.is_relative_to(base):
        raise ValueError("网站资料目录不在所选目录内")
    root.mkdir(parents=True, exist_ok=True)
    manifest = root / "RHMath-PDF-采集记录.jsonl"
    if manifest.is_symlink():
        raise ValueError("不接受符号链接形式的采集记录")
    hashes = load_records(manifest, root)
    url_records = load_url_records(manifest, root)
    redirect = SameOriginRedirect(scope)
    opener = build_opener(redirect)
    def request(url, conditional=None):
        if stop.is_set():
            raise InterruptedError("已取消")
        headers = {"User-Agent": AGENT, "Accept-Encoding": "identity"}
        headers.update(conditional or {})
        return opener.open(Request(url, headers=headers), timeout=15)
    robots = RobotFileParser()
    robots_url = urljoin(start, "/robots.txt")
    try:
        with request(robots_url) as response:
            body = response.read(MAX_PAGE + 1)
            if len(body) > MAX_PAGE:
                raise ValueError("robots.txt 超限，停止扫描")
            robots.parse(body.decode("utf-8", "replace").splitlines())
    except HTTPError as exc:
        if exc.code not in (404, 410):
            raise ValueError("无法确认网站访问规则：HTTP " + str(exc.code)) from exc
        robots.parse([])
    redirect.robots = robots
    delay = max(0.5, robots.crawl_delay(AGENT) or robots.crawl_delay("*") or 0.5)
    rate = robots.request_rate(AGENT) or robots.request_rate("*")
    if rate and rate.requests:
        delay = max(delay, rate.seconds / rate.requests)
    if delay > 120:
        raise ValueError("网站要求的访问间隔过长，停止扫描")
    pending = deque([(start, 0, "", "", False, start)])
    seen = set()
    stats = dict(pages=0, downloaded=0, duplicates=0, unchanged=0, resumed=0, retries=0, errors=0, bytes=0)
    attempts = {}
    dynamic_pages = 0
    pdfs = 0
    requests = 0
    while pending and not stop.is_set() and requests < PAGE_LIMIT + PDF_LIMIT:
        url, level, label, section, hinted, source = pending.popleft()
        if url in seen or not robots.can_fetch(AGENT, url):
            continue
        if stats["pages"] >= PAGE_LIMIT and not hinted:
            continue
        if pdfs >= PDF_LIMIT or stats["bytes"] >= MAX_TOTAL:
            break
        seen.add(url)
        requests += 1
        if stop.wait(delay):
            break
        tmp = None
        saved_partial = None
        resume_etag, resume_total = None, 0
        keep_partial = False
        try:
            conditional = {}
            prior = url_records.get(url)
            if prior:
                row, saved = prior
                if saved.is_file() and digest_file(saved) == row["sha256"]:
                    if row.get("etag"):
                        conditional["If-None-Match"] = row["etag"]
                    if row.get("last_modified"):
                        conditional["If-Modified-Since"] = row["last_modified"]
            saved_partial = read_checkpoint(root, url)
            headers = dict(conditional)
            if saved_partial and not conditional:
                headers.update({"Range": "bytes=" + str(saved_partial[0]["size"]) + "-", "If-Range": saved_partial[0]["etag"]})
            with request(url, headers) as response:
                final = response.geturl()
                if not robots.can_fetch(AGENT, final):
                    continue
                resumed = response.status == 206
                if resumed and (not saved_partial or "Range" not in headers or not valid_range(response, saved_partial, url)):
                    clear_checkpoint(root, url, saved_partial)
                    saved_partial = None
                    raise IncompleteRead(b"")
                if not resumed and saved_partial and "Range" in headers:
                    clear_checkpoint(root, url, saved_partial)
                    saved_partial = None
                head = response.read(1024)
                if resumed or b"%PDF-" in head:
                    if not hinted and level > depth + 1:
                        continue
                    length = response.headers.get("Content-Length", "")
                    expected = int(length) if length.isdigit() else None
                    if resumed:
                        expected = saved_partial[0]["total"] - saved_partial[0]["size"]
                    if expected is not None and expected > MAX_PDF:
                        raise ValueError("文件大小超限")
                    if final == url and response.headers.get("Content-Encoding", "identity").lower() == "identity":
                        tag = response.headers.get("ETag")
                        if strong_etag(tag) and expected is not None:
                            resume_etag = tag
                            resume_total = expected + (saved_partial[0]["size"] if resumed else 0)
                    with tempfile.NamedTemporaryFile(dir=root, prefix="rhmath-part-", suffix=".part", delete=False) as out:
                        tmp = Path(out.name)
                        size = 0
                        if resumed:
                            with saved_partial[1].open("rb") as old:
                                shutil.copyfileobj(old, out)
                            size = saved_partial[0]["size"]
                        original_size = size
                        chunk = head
                        while chunk:
                            if stop.is_set():
                                raise InterruptedError("已取消")
                            size += len(chunk)
                            stats["bytes"] += len(chunk)
                            if size > MAX_PDF or stats["bytes"] > MAX_TOTAL:
                                raise ValueError("文件或任务大小超限")
                            out.write(chunk)
                            chunk = response.read(128 * 1024)
                    if expected is not None and size - original_size != expected:
                        raise IncompleteRead(b"", max(0, expected - (size - original_size)))
                    with tmp.open("rb") as check:
                        check.seek(max(0, size - 4096))
                        if b"%%EOF" not in check.read():
                            raise ValueError("PDF 缺少结束标记")
                    sha = digest_file(tmp)
                    pdfs += 1
                    if resumed:
                        stats["resumed"] += 1
                    clear_checkpoint(root, url, saved_partial)
                    saved_partial = None
                    title, text, meta = file_details(tmp, label, final, response.headers.get_filename())
                    meta["document_type"] = document_type(title, section)
                    categories = classify(title, section, text, rules)
                    meta["category"] = categories[0]
                    if sha in hashes and hashes[sha].is_file() and digest_file(hashes[sha]) == sha:
                        stats["duplicates"] += 1
                        target = hashes[sha]
                        row = dict(url=final, requested_url=url, source=source, title=target.stem, path=target.relative_to(root).as_posix(), sha256=sha, size=size, etag=response.headers.get("ETag"), last_modified=response.headers.get("Last-Modified"))
                        row.update(meta)
                        append_record(manifest, row)
                        url_records[url] = (row, target)
                        emit("重复，跳过：" + target.name)
                        continue
                    folder = root.joinpath(*map(clean, categories))
                    if not folder.resolve().is_relative_to(root):
                        raise ValueError("不允许写入资料目录之外")
                    folder.mkdir(parents=True, exist_ok=True)
                    target = folder / (clean(title) + ".pdf")
                    n = 0
                    while target.exists():
                        if target.is_file() and not target.is_symlink() and digest_file(target) == sha:
                            break
                        n += 1
                        target = folder / (clean(title) + "-" + sha[:10] + "-" + str(n) + ".pdf")
                    if target.exists():
                        stats["duplicates"] += 1
                    else:
                        # 同目录原子创建，不覆盖已有文件；不跨文件系统。
                        os.link(tmp, target)
                        stats["downloaded"] += 1
                    hashes[sha] = target
                    row = dict(url=final, requested_url=url, source=source, title=title, path=target.relative_to(root).as_posix(), sha256=sha, size=size, etag=response.headers.get("ETag"), last_modified=response.headers.get("Last-Modified"))
                    row.update(meta)
                    append_record(manifest, row)
                    url_records[url] = (row, target)
                    emit("已归档：" + target.relative_to(root).as_posix())
                elif response.headers.get_content_type() in ("text/html","application/xhtml+xml"):
                    if level > depth:
                        continue
                    stats["pages"] += 1
                    body = head + response.read(MAX_PAGE + 1)
                    if len(body) > MAX_PAGE:
                        raise ValueError("网页体积超限")
                    parser = Links()
                    parser.feed(body.decode(response.headers.get_content_charset() or "utf-8", "replace"))
                    links = parser.links
                    if dynamic and dynamic_pages < MAX_DYNAMIC_PAGES and not stop.is_set():
                        dynamic_pages += 1
                        try:
                            rendered = render_links(final, scope, robots, delay, stop)
                            links = links + rendered
                            emit("动态页面发现链接：" + str(len(rendered)))
                        except Exception as exc:
                            emit("动态渲染未完成，继续静态扫描：" + clean(str(exc)))
                    for href, title, heading in links:
                        link = same_link(final, href, scope)
                        if not link or link in seen or len(pending) >= 2000:
                            continue
                        hint = pdf_hint(link, title)
                        if hint or level < depth:
                            pending.append((link, level + 1, title, heading or parser.title, hint, final))
                    emit("已扫描网页：" + str(stats["pages"]) + "；待处理：" + str(len(pending)))
                elif hinted:
                    emit("跳过非 PDF 资源")
        except InterruptedError:
            keep_partial = True
            break
        except Exception as exc:
            keep_partial = transient(exc)
            if isinstance(exc, HTTPError) and exc.code == 416 and saved_partial:
                clear_checkpoint(root, url, saved_partial)
                saved_partial = None
                exc.close()
                exc = IncompleteRead(b"")
            if isinstance(exc, HTTPError) and exc.code == 304 and conditional:
                clear_checkpoint(root, url, saved_partial)
                stats["unchanged"] += 1
                emit("源文件未变，省略下载：" + urlsplit(url).path[:160])
            elif transient(exc) and attempts.get(url, 0) < 2 and not stop.is_set():
                attempt = attempts.get(url, 0) + 1
                wait = retry_wait(exc, attempt, delay)
                if wait <= 120:
                    attempts[url] = attempt
                    stats["retries"] += 1
                    emit("临时网络错误，重试 " + str(attempt) + "/2：" + urlsplit(url).path[:160])
                    if stop.wait(wait):
                        break
                    seen.discard(url)
                    pending.appendleft((url, level, label, section, hinted, source))
                else:
                    stats["errors"] += 1
                    emit("服务器要求长时间等待，本次停止。")
                    break
            else:
                stats["errors"] += 1
                emit("跳过：" + clean(str(exc)) + " · " + urlsplit(url).path[:160])
            if isinstance(exc, HTTPError):
                exc.close()
        finally:
            if tmp is not None:
                preserved = False
                if keep_partial and resume_etag and resume_total:
                    try:
                        preserved = save_checkpoint(root, url, tmp, resume_etag, resume_total, saved_partial)
                        if preserved:
                            emit("已保存可验证的下载断点：" + urlsplit(url).path[:160])
                    except OSError as error:
                        emit("断点保存失败：" + clean(str(error)))
                if not preserved:
                    tmp.unlink(missing_ok=True)
    emit("已取消" if stop.is_set() else "扫描结束（受范围及数量上限约束）")
    emit(json.dumps(stats, ensure_ascii=False))
    return stats

def self_test():
    import unittest
    class Tests(unittest.TestCase):
        def test_names(self):
            self.assertEqual(clean("CON"), "_CON")
            self.assertNotIn("/", clean("../x"))
            self.assertEqual(classify("2025 数学竞赛", ""), ["数学竞赛","2025年"])
            self.assertEqual(classify("附件", ""), ["待分类资料"])
        def test_links(self):
            p = Links()
            p.feed('<title>数学</title><h2>高等代数</h2><a href="file.pdf">2024 试题</a>')
            self.assertEqual(p.links, [("file.pdf","2024 试题","高等代数")])
            scope = origin("https://example.com/a")
            self.assertEqual(same_link("https://example.com/a", "x.pdf#page=2", scope), "https://example.com/x.pdf")
            self.assertIsNone(same_link("https://example.com/a", "//other.com/x.pdf", scope))
        @unittest.skipUnless(os.environ.get("RHMATH_TEST_DYNAMIC") == "1", "可选 Chromium 动态测试")
        def test_dynamic_http(self):
            from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
            seen = []
            pdf = b"%PDF-1.4\nfixture\n%%EOF\n"
            class Handler(BaseHTTPRequestHandler):
                def log_message(self, *args):
                    pass
                def do_GET(self):
                    seen.append(self.path)
                    if self.path == "/robots.txt":
                        data, kind = b"User-agent: *\nDisallow: /blocked.js\n", "text/plain"
                    elif self.path == "/":
                        data = b'<script src="/dynamic.js"></script><script src="/blocked.js"></script>'
                        kind = "text/html"
                    elif self.path == "/dynamic.js":
                        data = b"document.body || document.addEventListener('DOMContentLoaded',()=>{document.body.innerHTML='<a href=\"/dynamic.pdf\">Dynamic PDF</a>'});"
                        kind = "application/javascript"
                    elif self.path == "/dynamic.pdf":
                        data, kind = pdf, "application/pdf"
                    else:
                        self.send_error(404)
                        return
                    self.send_response(200)
                    self.send_header("Content-Type", kind)
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
            server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with tempfile.TemporaryDirectory() as directory:
                    address = "http://127.0.0.1:" + str(server.server_port) + "/"
                    result = collect(address, directory, 0, emit=lambda _: None, dynamic=True)
                    self.assertEqual(result["downloaded"], 1)
                    self.assertNotIn("/blocked.js", seen)
                    self.assertEqual(list(Path(directory).rglob("*.pdf"))[0].read_bytes(), pdf)
            finally:
                server.shutdown()
                server.server_close()
                thread.join()
        def test_custom_categories(self):
            with tempfile.TemporaryDirectory() as directory:
                path = Path(directory) / "RHMath-PDF-分类规则.json"
                path.write_text(json.dumps([{"category":"机器学习","keywords":["transformer","神经网络"]}], ensure_ascii=False), encoding="utf-8")
                rules = load_category_rules(directory)
                self.assertEqual(classify("2025 Transformer 论文", "", rules=rules), ["机器学习","2025年"])
                self.assertEqual(classify("数学分析讲义", "", rules=rules), ["数学分析"])
                path.write_text(json.dumps([{"category":"../escape","keywords":["x"]}]), encoding="utf-8")
                with self.assertRaises(ValueError):
                    load_category_rules(directory)
        def test_real_pdf_metadata(self):
            try:
                from pypdf import PdfWriter
            except ImportError:
                self.skipTest("可选 pypdf 未安装")
            with tempfile.TemporaryDirectory() as directory:
                path = Path(directory) / "sample.pdf"
                writer = PdfWriter()
                writer.add_blank_page(width=200, height=200)
                writer.add_metadata({"/Title":"2025 数学分析讲义", "/Author":"Example Author", "/Subject":"DOI: 10.1000/example"})
                with path.open("wb") as out:
                    writer.write(out)
                title, text, meta = file_details(path, "附件", "https://example.com/sample.pdf", "sample.pdf")
                self.assertEqual(title, "2025 数学分析讲义")
                self.assertEqual(meta["author"], "Example Author")
                self.assertEqual(meta["pages"], 1)
                self.assertEqual(meta["doi_candidate"], "10.1000/example")
                self.assertEqual(meta["year_candidate"], "2025")
                self.assertEqual(meta["extraction"], "needs_ocr")
        def test_catalog_search(self):
            with tempfile.TemporaryDirectory() as directory:
                root = Path(directory).resolve() / "example.com"
                root.mkdir()
                file = root / "a.pdf"
                file.write_bytes(b"test")
                record = dict(path="a.pdf", sha256=digest_file(file), url="https://example.com/a.pdf", title="数学分析讲义", author="Ada", category="数学分析", text_excerpt="uniform convergence", size=4)
                append_record(root / "RHMath-PDF-采集记录.jsonl", record)
                self.assertEqual(len(search_catalog(directory, "ada convergence")), 1)
                self.assertEqual(len(search_catalog(directory, "数学", "数学分析")), 1)
                self.assertEqual(search_catalog(directory, "数学", "物理"), [])
                self.assertEqual(search_catalog(directory, "missing"), [])
        def test_project_handoff(self):
            with tempfile.TemporaryDirectory() as directory:
                base = Path(directory).resolve()
                file = base / "a.pdf"
                file.write_bytes(b"%PDF-1.4\nfixture\n")
                row = dict(path="a.pdf", sha256=digest_file(file), size=file.stat().st_size, url="https://example.com/private", text_excerpt="private")
                target = base / "handoff.json"
                _, count = export_project_handoff(base, [row, row], target)
                self.assertEqual(count, 1)
                self.assertEqual(json.loads(target.read_bytes()), dict(schema="rhmath-pdf-project-handoff/1", files=[dict(sha256=row["sha256"], name="a.pdf", bytes=row["size"])]))
                with self.assertRaises(FileExistsError):
                    export_project_handoff(base, [row], target)
                with self.assertRaises(ValueError):
                    export_project_handoff(base, [{**row, "sha256": "0"*64}], base / "wrong.json")
                self.assertFalse((base / "wrong.json").exists())
                with self.assertRaises(ValueError):
                    export_project_handoff(base, [{**row, "path": "../outside.pdf"}], base / "outside.json")
        def test_literature_handoff(self):
            with tempfile.TemporaryDirectory() as directory:
                base = Path(directory).resolve()
                file = base / "a.pdf"
                file.write_bytes(b"%PDF-1.4\nfixture\n")
                row = dict(path="a.pdf", sha256=digest_file(file), size=file.stat().st_size,
                           title="Article", author="Example\nAuthor", doi_candidate="10.1234/ref",
                           year_candidate="2025", url="https://example.com/private", text_excerpt="private")
                target = base / "candidates.json"
                _, count = export_literature_candidates(base, [row, row], target)
                self.assertEqual(count, 1)
                self.assertEqual(json.loads(target.read_bytes()), dict(schema="rhmath-pdf-literature-candidates/1", records=[
                    dict(title="Article", sha256=row["sha256"], authorCandidate="Example Author", doiCandidate="10.1234/ref", yearCandidate=2025)]))
                with self.assertRaises(ValueError):
                    export_literature_candidates(base, [{**row, "sha256": "0"*64}], base / "bad.json")
                self.assertFalse((base / "bad.json").exists())
        def test_bibliographic_candidates(self):
            self.assertEqual(extract_doi("doi: 10.1000/ABC-12."), "10.1000/ABC-12")
            self.assertEqual(extract_doi("no DOI"), "")
            self.assertEqual(document_type("2025 数学竞赛试题及解析", ""), "试题及解析")
            self.assertEqual(document_type("lecture notes", ""), "讲义")
        def test_batch_report_cancelled(self):
            with tempfile.TemporaryDirectory() as directory:
                stop = threading.Event()
                stop.set()
                urls = ["https://example.com/a", "https://example.org/b"]
                rows = collect_batch(urls, directory, stop=stop, emit=lambda _: None)
                self.assertEqual([row["status"] for row in rows], ["not_started", "not_started"])
                path = next(Path(directory).glob("RHMath-批次报告-*.json"))
                self.assertEqual(json.loads(path.read_text(encoding="utf-8"))["tasks"], rows)
        def test_batch_urls(self):
            self.assertEqual(parse_urls("https://example.com/a#one\nhttps://example.com/a#two\n\nhttps://example.org/b"), ["https://example.com/a", "https://example.org/b"])
            with self.assertRaises(ValueError):
                parse_urls("file:///tmp/test")
            with self.assertRaises(ValueError):
                parse_urls("\n".join("https://example.com/" + str(i) for i in range(21)))
        def test_catalog(self):
            with tempfile.TemporaryDirectory() as directory:
                root = Path(directory).resolve() / "example.com"
                root.mkdir()
                file = root / "a.pdf"
                file.write_bytes(b"test")
                record = dict(path="a.pdf", sha256=digest_file(file), url="https://example.com/a.pdf", title="=1+1", size=4)
                append_record(root / "RHMath-PDF-采集记录.jsonl", record)
                path, count = export_catalog(directory)
                self.assertEqual(count, 1)
                self.assertIn("'=1+1", path.read_text(encoding="utf-8-sig"))
                self.assertEqual(csv_safe(" @SUM(1)"), "' @SUM(1)")
        def test_retry_policy(self):
            from email.message import Message
            headers = Message()
            headers["Retry-After"] = "10"
            error = HTTPError("https://example.com", 429, "limited", headers, None)
            self.assertTrue(transient(error))
            self.assertEqual(retry_wait(error, 1, 0.5), 10)
            self.assertFalse(transient(HTTPError("https://example.com", 403, "forbidden", headers, None)))
        def test_resume_http(self):
            from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
            from socket import SHUT_RDWR
            pdf = b"%PDF-1.4\n" + b"X" * (400 * 1024) + b"\n%%EOF\n"
            received = []
            class Handler(BaseHTTPRequestHandler):
                def log_message(self, *args):
                    pass
                def do_GET(self):
                    if self.path == "/robots.txt":
                        self.send_error(404)
                        return
                    requested = self.headers.get("Range")
                    received.append(requested)
                    offset = int(requested.removeprefix("bytes=").removesuffix("-")) if requested else 0
                    self.send_response(206 if requested else 200)
                    self.send_header("Content-Type", "application/pdf")
                    self.send_header("Content-Length", str(len(pdf) - offset))
                    self.send_header("ETag", '"resume-v1"')
                    if requested:
                        self.send_header("Content-Range", f"bytes {offset}-{len(pdf)-1}/{len(pdf)}")
                    self.end_headers()
                    if len(received) == 1:
                        self.wfile.write(pdf[:200 * 1024])
                        self.wfile.flush()
                        self.connection.shutdown(SHUT_RDWR)
                    else:
                        self.wfile.write(pdf[offset:])
            server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with tempfile.TemporaryDirectory() as directory:
                    url = "http://127.0.0.1:" + str(server.server_port) + "/large.pdf"
                    result = collect(url, directory, 0, emit=lambda _: None)
                    self.assertEqual(result["downloaded"], 1)
                    self.assertEqual(result["resumed"], 1)
                    self.assertEqual(result["retries"], 1)
                    self.assertIsNone(received[0])
                    self.assertTrue(received[1].startswith("bytes="))
                    self.assertEqual(list(Path(directory).rglob("*.pdf"))[0].read_bytes(), pdf)
                    self.assertFalse(list(Path(directory).rglob("*.part")))
                    self.assertFalse(list(Path(directory).rglob(".rhmath-resume-*.json")))
            finally:
                server.shutdown()
                server.server_close()
                thread.join()
        def test_checkpoint_validation(self):
            with tempfile.TemporaryDirectory() as directory:
                root = Path(directory).resolve()
                url = "https://example.com/a.pdf"
                part = root / "rhmath-part-demo.part"
                part.write_bytes(b"%PDF-1.4\npartial")
                self.assertFalse(save_checkpoint(root, url, part, 'W/"weak"', 100, None))
                self.assertTrue(save_checkpoint(root, url, part, '"strong"', 100, None))
                self.assertEqual(read_checkpoint(root, url)[1], part)
                part.write_bytes(b"%PDF-1.4\nchanged")
                self.assertIsNone(read_checkpoint(root, url))
        def test_http_end_to_end(self):
            from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
            requests = []
            pdf = b"%PDF-1.4\nmock fixture for transport tests\n%%EOF\n"
            class Handler(BaseHTTPRequestHandler):
                def log_message(self, *args):
                    pass
                def do_GET(self):
                    requests.append((self.path, self.headers.get("If-None-Match")))
                    if self.path == "/robots.txt":
                        data = b"User-agent: *\nDisallow: /blocked.pdf\n"
                        kind = "text/plain"
                    elif self.path == "/":
                        data = '<h2>数学竞赛</h2><a href="/exam.pdf">2025 试题</a><a href="/same.pdf">附件</a><a href="/blocked.pdf">禁止</a>'.encode()
                        kind = "text/html; charset=utf-8"
                    elif self.path in ("/exam.pdf", "/same.pdf"):
                        if self.headers.get("If-None-Match") == '"fixture-v1"':
                            self.send_response(304)
                            self.end_headers()
                            return
                        data, kind = pdf, "application/pdf"
                    else:
                        self.send_error(404)
                        return
                    self.send_response(200)
                    self.send_header("Content-Type", kind)
                    self.send_header("Content-Length", str(len(data)))
                    if kind == "application/pdf":
                        self.send_header("ETag", '"fixture-v1"')
                    self.end_headers()
                    self.wfile.write(data)
            server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with tempfile.TemporaryDirectory() as directory:
                    address = "http://127.0.0.1:" + str(server.server_port) + "/"
                    result = collect(address, directory, 0, emit=lambda _: None)
                    self.assertEqual(result["downloaded"], 1)
                    self.assertEqual(result["duplicates"], 1)
                    self.assertEqual(result["errors"], 0)
                    files = list(Path(directory).rglob("*.pdf"))
                    self.assertEqual(len(files), 1)
                    self.assertEqual(files[0].read_bytes(), pdf)
                    self.assertIn("2025年", files[0].parts)
                    self.assertNotIn(("/blocked.pdf", None), requests)
                    result = collect(address, directory, 0, emit=lambda _: None)
                    self.assertEqual(result["unchanged"], 2)
                    self.assertEqual(result["downloaded"], 0)
                    # 损坏的本机副本不得被条件请求误判为已下载。
                    files[0].write_bytes(b"corrupt")
                    result = collect(address, directory, 0, emit=lambda _: None)
                    self.assertEqual(result["downloaded"], 1)
                    self.assertEqual(result["unchanged"], 0)
            finally:
                server.shutdown()
                server.server_close()
                thread.join()
        def test_manifest(self):
            with tempfile.TemporaryDirectory() as directory:
                root = Path(directory).resolve()
                target = root / "a.pdf"
                target.write_bytes(b"test")
                sha = digest_file(target)
                manifest = root / "records.jsonl"
                append_record(manifest, dict(path="a.pdf", sha256=sha))
                append_record(manifest, dict(path="../outside", sha256="bad"))
                self.assertEqual(load_records(manifest, root), {sha: target})
    result = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Tests))
    return 0 if result.wasSuccessful() else 1

def gui():
    import tkinter as tk
    from tkinter import ttk, filedialog, messagebox
    app = tk.Tk()
    app.title("RHMath · PDF 智能采集")
    app.geometry("840x650")
    frame = ttk.Frame(app, padding=14)
    frame.pack(fill="both", expand=True)
    dynamic = tk.BooleanVar(value=False)
    folder = tk.StringVar(value=str(Path.home() / "Documents" / "RHMath-PDF"))
    depth = tk.IntVar(value=1)
    ttk.Label(frame, text="网页网址（每行一个，最多 20 个）").pack(anchor="w")
    urls = tk.Text(frame, height=4, wrap="none")
    urls.pack(fill="x", pady=5)
    ttk.Label(frame, text="保存目录").pack(anchor="w")
    ttk.Entry(frame, textvariable=folder).pack(fill="x", pady=5)
    render_option = ttk.Checkbutton(frame, text="启用动态网页发现（Python 版需另装 Playwright Chromium）", variable=dynamic)
    render_option.pack(anchor="w")
    if getattr(sys, "frozen", False):
        render_option.configure(state="disabled")
    ttk.Button(frame, text="选择保存目录", command=lambda: folder.set(filedialog.askdirectory() or folder.get())).pack(anchor="w")
    ttk.Label(frame, text="同站扫描深度（0=当前网页，1=下一层，最多3）").pack(anchor="w", pady=(8,0))
    ttk.Spinbox(frame, from_=0, to=3, textvariable=depth, width=5).pack(anchor="w")
    ttk.Label(frame, text="仅采集授权公开资料；不上传原件，不使用模型 API。").pack(anchor="w", pady=8)
    controls = ttk.Frame(frame)
    controls.pack(fill="x")
    logs = tk.Text(frame, wrap="word", height=15)
    logs.pack(fill="both", expand=True, pady=8)
    events = queue.Queue()
    stop = threading.Event()
    worker = None
    def start():
        nonlocal worker
        try:
            addresses, directory, layers = parse_urls(urls.get("1.0", "end")), folder.get().strip(), depth.get()
            render = dynamic.get()
            if not directory or not 0 <= layers <= 3:
                raise ValueError("请填写保存目录及有效深度")
        except Exception as exc:
            messagebox.showerror("输入错误", str(exc))
            return
        if not messagebox.askyesno("确认采集", "确认你有权下载目标网页的公开资料？"):
            return
        stop.clear()
        run.configure(state="disabled")
        cancel.configure(state="normal")
        def work():
            try:
                collect_batch(addresses, directory, layers, stop, events.put, dynamic=render)
            except Exception as exc:
                events.put("任务失败：" + str(exc))
            finally:
                events.put(None)
        worker = threading.Thread(target=work, daemon=False)
        worker.start()
    run = ttk.Button(controls, text="开始扫描并下载", command=start)
    run.pack(side="left")
    cancel = ttk.Button(controls, text="取消任务", command=stop.set, state="disabled")
    cancel.pack(side="left", padx=8)
    def open_folder():
        try:
            target = Path(folder.get()).expanduser().resolve()
            target.mkdir(parents=True, exist_ok=True)
            if os.name == "nt":
                os.startfile(str(target))
            else:
                messagebox.showinfo("保存目录", str(target))
        except OSError as exc:
            messagebox.showerror("目录错误", str(exc))
    ttk.Button(controls, text="打开保存目录", command=open_folder).pack(side="left")
    def export():
        try:
            if worker and worker.is_alive():
                messagebox.showinfo("资料目录", "请先结束当前采集任务。")
                return
            path, count = export_catalog(folder.get())
            messagebox.showinfo("资料目录", "已导出 " + str(count) + " 条来源记录：\n" + str(path))
        except (OSError, ValueError) as exc:
            messagebox.showerror("导出失败", str(exc))
    ttk.Button(controls, text="导出 CSV 目录", command=export).pack(side="left", padx=8)
    def search_window():
        if worker and worker.is_alive():
            messagebox.showinfo("资料检索", "请先结束当前采集任务。")
            return
        base = Path(folder.get()).expanduser().resolve()
        window = tk.Toplevel(app)
        window.title("RHMath · 本机资料检索")
        window.geometry("900x460")
        query = tk.StringVar()
        ttk.Label(window, text="标题、作者、DOI、学科、类型或正文摘录（空格分隔关键词）").pack(anchor="w", padx=10, pady=5)
        entry = ttk.Entry(window, textvariable=query)
        entry.pack(fill="x", padx=10)
        tree = ttk.Treeview(window, columns=("title","author","category","kind","year"), show="headings", selectmode="extended")
        for key, label, width in (("title","标题",330),("author","作者",140),("category","分类",120),("kind","资料类型",100),("year","年份候选",85)):
            tree.heading(key, text=label)
            tree.column(key, width=width)
        tree.pack(fill="both", expand=True, padx=10, pady=8)
        status = tk.StringVar()
        ttk.Label(window, textvariable=status).pack(anchor="w", padx=10)
        selected = {}
        def refresh(event=None):
            tree.delete(*tree.get_children())
            selected.clear()
            try:
                rows = search_catalog(base, query.get(), limit=200)
                for row in rows:
                    ident = tree.insert("", "end", values=tuple(row.get(k) or "" for k in ("title","author","category","document_type","year_candidate")))
                    selected[ident] = row
                status.set("显示 " + str(len(rows)) + " 条记录（最多 200 条；仅检索已保存台账）")
            except Exception as error:
                status.set("检索失败：" + str(error))
        def open_selected():
            try:
                ident = tree.selection()
                if not ident:
                    return
                path = (base / selected[ident[0]]["path"]).resolve()
                if not path.is_relative_to(base) or path.suffix.lower() != ".pdf" or not path.is_file():
                    raise ValueError("原始 PDF 已不存在或超出保存目录")
                if os.name == "nt":
                    os.startfile(str(path))
                else:
                    messagebox.showinfo("文件位置", str(path), parent=window)
            except (OSError, ValueError) as error:
                messagebox.showerror("打开失败", str(error), parent=window)
        def export_handoff(literature=False):
            if worker and worker.is_alive():
                messagebox.showinfo("项目交接", "请先结束采集任务。", parent=window)
                return
            try:
                chosen = [selected[i] for i in tree.selection()]
                if not chosen:
                    raise ValueError("请先多选需要交接的资料")
                target = filedialog.asksaveasfilename(parent=window, defaultextension=".json", initialfile="RHMath-PDF-文献候选.json" if literature else "RHMath-PDF-项目交接.json", filetypes=[("JSON", "*.json")])
                if not target:
                    return
                exporter = export_literature_candidates if literature else export_project_handoff
                _, count = exporter(base, chosen, target)
                message = ("请在文献综述工作台导入候选题录，核对作者、DOI 和年份；未上传。" if literature else "请在统一项目中心选择交接清单及对应原件；未上传。")
                messagebox.showinfo("项目交接", f"已导出 {count} 份唯一资料。" + message, parent=window)
            except (OSError, ValueError, KeyError) as error:
                messagebox.showerror("交接失败", str(error), parent=window)
        actions = ttk.Frame(window)
        actions.pack(pady=8)
        ttk.Button(actions, text="检索", command=refresh).pack(side="left", padx=5)
        ttk.Button(actions, text="打开 PDF", command=open_selected).pack(side="left", padx=5)
        ttk.Button(actions, text="导出所选项目交接", command=export_handoff).pack(side="left", padx=5)
        ttk.Button(actions, text="导出文献候选", command=lambda: export_handoff(True)).pack(side="left", padx=5)
        entry.bind("<Return>", refresh)
        refresh()
    ttk.Button(controls, text="资料检索", command=search_window).pack(side="left")
    def poll():
        while not events.empty():
            item = events.get()
            if item is None:
                run.configure(state="normal")
                cancel.configure(state="disabled")
            else:
                logs.insert("end", str(item) + "\n")
                logs.see("end")
        app.after(100, poll)
    def close():
        if worker and worker.is_alive():
            stop.set()
            app.after(200, close)
        else:
            app.destroy()
    app.protocol("WM_DELETE_WINDOW", close)
    poll()
    app.mainloop()

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--export-catalog", action="store_true", help="导出保存目录中已有来源台账")
    parser.add_argument("--search", help="检索本机台账的标题、作者、分类及正文摘录")
    parser.add_argument("--category", default="", help="检索时限定分类")
    parser.add_argument("--url", action="append", help="可重复指定，每批最多 20 个")
    parser.add_argument("--dynamic", action="store_true", help="可选隔离 Chromium 动态链接发现")
    parser.add_argument("--output", default="RHMath-PDF")
    parser.add_argument("--depth", type=int, default=1)
    args = parser.parse_args()
    if args.self_test:
        raise SystemExit(self_test())
    if args.dynamic and getattr(sys, "frozen", False):
        parser.error("便携 EXE 不包含 Chromium，请使用 Python 版动态采集")
    if args.search is not None:
        print(json.dumps(search_catalog(args.output, args.search, args.category), ensure_ascii=False, indent=2))
    elif args.export_catalog:
        print(export_catalog(args.output))
    elif args.url:
        reports = collect_batch(args.url, args.output, args.depth, dynamic=args.dynamic)
        if any(row["status"] == "failed" or row.get("stats", {}).get("errors") for row in reports):
            raise SystemExit(1)
    else:
        gui()
