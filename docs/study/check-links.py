"""Check relative file links in the study guides and the README entry point."""

from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit


INLINE_LINK = re.compile(r"\]\(<?([^\s)>]+)>?\)")


def check_links(document, repository):
    checked = 0
    broken = []
    for line_number, line in enumerate(document.read_text(encoding="utf-8").splitlines(), 1):
        for match in INLINE_LINK.finditer(line):
            url = urlsplit(match[1])
            if url.scheme or url.netloc or not url.path:
                continue
            checked += 1
            target = (document.parent / unquote(url.path)).resolve()
            if not target.is_relative_to(repository) or not target.exists():
                broken.append(f"{document.relative_to(repository)}:{line_number}: {match[1]}")
    return checked, broken


def main():
    study = Path(__file__).resolve().parent
    repository = study.parents[1]
    documents = sorted(study.rglob("*.md")) + [repository / "README.md"]
    count = 0
    broken = []
    for document in documents:
        checked, errors = check_links(document, repository)
        count += checked
        broken.extend(errors)
    if broken:
        print("\n".join(broken), file=sys.stderr)
        return 1
    print(f"Checked {count} relative file links across {len(documents)} Markdown files.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
