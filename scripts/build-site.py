#!/usr/bin/env python3
"""Build the public pages (home, privacy policy, account deletion) into site/.

Firebase Hosting runs this before every deploy (see firebase.json), so the
Markdown files in docs/ stay the only source for the policy text.
Needs the Python "markdown" package.
"""
import os
import re

import markdown

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site")

HOME = """# Tuckaway

Tuckaway is an expense tracker for Android, made by Quiet Shelf. It keeps your
transactions on your phone. If you turn it on, it can find payments in your
UPI, banking and card notifications and list them for you to review. Signing
in with Google is optional.

- [Privacy policy](/privacy-policy)
- [Delete your account](/delete-account)
"""

PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>
body {{ font: 17px/1.6 system-ui, sans-serif; max-width: 42rem; margin: 0 auto; padding: 1.5rem; color: #1c1917; background: #fafaf9; }}
h1, h2 {{ line-height: 1.25; }}
a {{ color: #1d4ed8; overflow-wrap: anywhere; }}
nav {{ margin-top: 3rem; padding-top: 1rem; border-top: 1px solid #d6d3d1; font-size: 0.9rem; }}
@media (prefers-color-scheme: dark) {{ body {{ color: #e7e5e4; background: #1c1917; }} a {{ color: #93c5fd; }} nav {{ border-color: #44403c; }} }}
</style>
</head>
<body>
{body}
<nav><a href="/">Tuckaway</a> · <a href="/privacy-policy">Privacy policy</a> · <a href="/delete-account">Delete your account</a></nav>
</body>
</html>
"""


def render(text: str) -> str:
    # The docs link to each other as "name.md"; on the site that is the page "/name".
    text = re.sub(r"\]\(([\w-]+)\.md\)", r"](/\1)", text)
    # Bare URLs and email addresses are not links in Markdown unless wrapped in <>.
    text = re.sub(r"(?<![(<\[\w])(https?://[^\s)>]*[^\s)>.,])", r"<\1>", text)
    text = re.sub(r"(?<![<\w/.])([\w.+-]+@[\w-]+(?:\.[\w-]+)+)", r"<\1>", text)
    return markdown.markdown(text)


def write(name: str, text: str) -> None:
    title = text.lstrip().splitlines()[0].lstrip("# ").strip()
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        f.write(PAGE.format(title=title, body=render(text)))


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    write("index.html", HOME)
    for doc in ("privacy-policy", "delete-account"):
        with open(os.path.join(ROOT, "docs", doc + ".md"), encoding="utf-8") as f:
            write(doc + ".html", f.read())
    # The one check: every page built, and no link still points at a .md file.
    for name in ("index.html", "privacy-policy.html", "delete-account.html"):
        html = open(os.path.join(OUT, name), encoding="utf-8").read()
        assert "<h1>" in html and '.md"' not in html, name
    print("site/ built: index, privacy-policy, delete-account")


if __name__ == "__main__":
    main()
