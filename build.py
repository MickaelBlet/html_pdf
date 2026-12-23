#!/usr/bin/env python3
"""Assemble src/ en un seul fichier autonome : index.html."""
import re
from pathlib import Path

root = Path(__file__).resolve().parent
src = root / 'src'


def script(m):
    code = (src / m[1]).read_text('utf-8')
    # Ces séquences termineraient ou perturberaient la balise <script>.
    code = re.sub(r'</(script)', r'<\\/\1', code, flags=re.I).replace('<!--', r'<\!--')
    return f'<script>\n{code}\n</script>'


def style(m):
    return f'<style>\n{(src / m[1]).read_text("utf-8")}</style>'


html = (src / 'index.html').read_text('utf-8')
html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', style, html)
html = re.sub(r'<script src="([^"]+)"></script>', script, html)
note = '<!-- Fichier généré par build.py : modifier src/, puis relancer. -->'
html = html.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n' + note, 1)
(root / 'index.html').write_text(html, 'utf-8')
print('index.html :', (root / 'index.html').stat().st_size // 1024, 'Ko')
