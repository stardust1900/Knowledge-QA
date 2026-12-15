import re
import shutil
import subprocess
import sys
import time
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "prepare-rag" / "files"

SOURCES = [
    (
        "论语选读.txt",
        "https://www.gutenberg.org/cache/epub/23839/pg23839.txt",
        False,
        "gutenberg",
    ),
    (
        "道德经.txt",
        "https://gist.githubusercontent.com/SbF514/3b57922254cf05bd16cd1dab67e0f95c/raw",
        False,
        None,
    ),
    (
        "孙子兵法.txt",
        "https://raw.githubusercontent.com/cloudfoundry-attic/multi-buildpack/master/src/compile/vendor/golang.org/x/text/encoding/testdata/sunzi-bingfa-simplified-utf-8.txt",
        False,
        None,
    ),
    ("HTTP语义-RFC9110.txt", "https://www.rfc-editor.org/rfc/rfc9110.txt", False, None),
    ("Python之禅.txt", "https://peps.python.org/pep-0020/", True, "pep20"),
]


class TextExtractor(HTMLParser):
    SKIP = {"script", "style", "noscript", "svg", "nav", "header", "footer"}
    BLOCK = {"p", "div", "br", "li", "h1", "h2", "h3", "h4", "tr", "section", "article"}

    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip_depth = 0

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip_depth += 1
        elif not self.skip_depth and tag in self.BLOCK:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in self.SKIP:
            self.skip_depth = max(0, self.skip_depth - 1)
        elif not self.skip_depth and tag in self.BLOCK:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skip_depth:
            self.parts.append(data)

    def text(self):
        raw = "".join(self.parts)
        lines = [re.sub(r"[ \t]+", " ", line).strip() for line in raw.splitlines()]
        return "\n".join(line for line in lines if line)


def fetch_with_curl(url: str) -> str:
    curl = shutil.which("curl.exe") or shutil.which("curl")
    if not curl:
        raise RuntimeError("curl is not available")
    result = subprocess.run(
        [curl, "-L", "--fail", "--max-time", "90", "-A", "Mozilla/5.0", url],
        capture_output=True,
        check=True,
    )
    return result.stdout.decode("utf-8", errors="replace")


def fetch(url: str, attempts: int = 3) -> str:
    last_error = None
    for attempt in range(1, attempts + 1):
        request = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (compatible; Knowledge-QA/1.0)",
                "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                charset = response.headers.get_content_charset() or "utf-8"
                return response.read().decode(charset, errors="replace")
        except Exception as exc:
            last_error = exc
            if attempt < attempts:
                print(f"  retry {attempt}/{attempts - 1} after error: {exc}", file=sys.stderr)
                time.sleep(2 * attempt)

    print(f"  urllib failed, retrying with curl: {last_error}", file=sys.stderr)
    return fetch_with_curl(url)


def strip_gutenberg(text: str) -> str:
    start = text.find("*** START OF THE PROJECT GUTENBERG EBOOK")
    if start != -1:
        text = text[start:]
    end = text.find("*** END OF THE PROJECT GUTENBERG EBOOK")
    if end != -1:
        text = text[:end]
    for marker in ("學而第一", "学而第一"):
        index = text.find(marker)
        if index != -1:
            return text[index:]
    return text


def clean_pep20(text: str) -> str:
    start = text.find("Beautiful is better than ugly.")
    if start == -1:
        return text
    text = "The Zen of Python\n\n" + text[start:]
    end = text.find("References")
    return text[:end] if end != -1 else text


def html_to_text(raw_html: str) -> str:
    parser = TextExtractor()
    parser.feed(raw_html)
    return parser.text()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    failed = []

    for filename, url, is_html, cleaner in SOURCES:
        target = OUT / filename
        try:
            print(f"Downloading {filename} ...")
            content = fetch(url)
            if is_html:
                content = html_to_text(content)
            if cleaner == "gutenberg":
                content = strip_gutenberg(content)
            elif cleaner == "pep20":
                content = clean_pep20(content)
            target.write_text(content.strip() + "\n", encoding="utf-8")
            print(f"  -> {target.relative_to(ROOT)} ({len(content)} chars)")
        except Exception as exc:
            failed.append(filename)
            print(f"  !! Failed: {filename}: {exc}", file=sys.stderr)

    if failed:
        print("\nFailed files: " + ", ".join(failed), file=sys.stderr)
        sys.exit(1)

    print("\nDone. Next: npm run prepare-rag")


if __name__ == "__main__":
    main()
