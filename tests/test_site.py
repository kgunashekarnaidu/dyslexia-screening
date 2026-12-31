"""The site is Home, Screening and History. Every link and file the pages point to must exist, and the Firestore rules must match the fields the app saves."""
import re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
DOCS, PM = ROOT / 'docs', ROOT / 'project-material'

def targets(html):
    for m in re.finditer(r'(?:href|src)="([^"#?]+)', html):
        t = m.group(1)
        if re.match(r'(https?:|mailto:|data:|javascript:)', t):
            continue
        yield t

def test_nav_is_the_product_menu():
    nav = (DOCS / 'js' / 'nav.js').read_text(encoding='utf-8')
    assert "['index.html','Home'],['screening.html','Screening'],['history.html','History']]" in nav
    for gone in ('how-it-works', 'results.html', 'limitations', 'next-steps', 'team.html'):
        assert gone not in nav

def test_old_pages_are_not_in_the_site():
    for n in ('how-it-works', 'results', 'limitations', 'next-steps', 'team'):
        assert not (DOCS / f'{n}.html').exists(), n
        assert (PM / f'{n}.html').exists(), n

def test_every_site_link_resolves():
    for f in DOCS.glob('*.html'):
        for t in targets(f.read_text(encoding='utf-8')):
            assert (DOCS / t).exists(), f'{f.name} points to missing {t}'

def test_every_project_page_link_resolves():
    for f in PM.glob('*.html'):
        for t in targets(f.read_text(encoding='utf-8')):
            assert (PM / t).resolve().exists(), f'{f.name} points to missing {t}'

def test_service_worker_lists_only_existing_files():
    sw = (DOCS / 'sw.js').read_text(encoding='utf-8')
    for t in re.findall(r'"([A-Za-z0-9_./-]+\.(?:html|js|css|onnx|png|svg|woff2|json|wasm|webmanifest))"', sw):
        assert (DOCS / t).exists(), t

def test_firestore_rules_match_saved_fields():
    store = (DOCS / 'js' / 'store.js').read_text(encoding='utf-8')
    fields = set(re.findall(r"'([A-Za-z_]+)'", re.search(r'var FIELDS = \[(.*?)\];', store, re.S).group(1)))
    fields |= {'childName', 'sex', 'screenerName', 'organisation', 'screenedBy', 'className', 'quiz'}      # optional fields, added to a record only when filled in
    rules = (ROOT / 'firestore.rules').read_text(encoding='utf-8')
    allowed = set(re.findall(r"'([A-Za-z_]+)'", re.search(r'hasOnly\(\[(.*?)\]\)', rules, re.S).group(1)))
    assert fields == allowed, (fields ^ allowed)
