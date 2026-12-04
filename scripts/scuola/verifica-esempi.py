#!/usr/bin/env python3
"""Check that every code example in docs/scuola/*.md is a verbatim excerpt.

An example is a fenced block whose previous non-empty line carries
`<repo>` `<path>:<first>-<last>`. Every non-blank line of the block must
appear, in order, in that file between the given lines (small slack for
rounding). Repos are read from SCUOLA_REPO_DIR (default ~/.cache/scuola-repo).
The downloaded files are only read, never executed.
"""
import os
import re
import sys
from pathlib import Path

REF = re.compile(r"`([\w.-]+)`\s+`([^`:]+):(\d+)-(\d+)`")
SLACK = 4
MAX_LINES = 15


def norm(line: str) -> str:
    return " ".join(line.split())


def check_block(base: Path, repo: str, rel: str, first: int, last: int, block: list[str]):
    path = base / repo / rel
    if not path.is_file():
        return f"file not found: {repo}/{rel}"
    lines = [norm(x) for x in path.read_text(errors="replace").splitlines()]
    window = lines[max(0, first - 1 - SLACK) : last + SLACK]
    wanted = [norm(x) for x in block if x.strip()]
    if len(block) > MAX_LINES:
        return f"example longer than {MAX_LINES} lines ({len(block)})"
    pos = 0
    for want in wanted:
        try:
            pos = window.index(want, pos) + 1
        except ValueError:
            return f"line not found in {repo}/{rel}:{first}-{last}: {want[:80]}"
    return None


def check_file(md: Path, base: Path) -> list[str]:
    errors = []
    text = md.read_text().splitlines()
    i = 0
    total = 0
    while i < len(text):
        if text[i].startswith("```") and len(text[i]) > 3 or text[i].strip() == "```":
            start = i
            j = i + 1
            while j < len(text) and not text[j].startswith("```"):
                j += 1
            block = text[start + 1 : j]
            k = start - 1
            while k >= 0 and not text[k].strip():
                k -= 1
            m = REF.search(text[k]) if k >= 0 else None
            if m:
                total += 1
                err = check_block(base, m.group(1), m.group(2), int(m.group(3)), int(m.group(4)), block)
                if err:
                    errors.append(f"{md.name}:{start + 1}: {err}")
            i = j + 1
        else:
            i += 1
    print(f"{md.name}: {total} examples with a source")
    return errors


def main() -> int:
    base = Path(os.environ.get("SCUOLA_REPO_DIR", str(Path.home() / ".cache/scuola-repo")))
    files = [Path(a) for a in sys.argv[1:]] or sorted(Path("docs/scuola").glob("*.md"))
    errors = []
    for f in files:
        errors += check_file(f, base)
    for e in errors:
        print("ERROR", e)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
