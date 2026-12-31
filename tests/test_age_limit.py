"""The site is for children aged 6 to 12. Ages 8 to 11 are normal, 6, 7 and 12 carry a caution, anything else is blocked."""
import json, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def node(expr):
    code = "const R=require('%s');console.log(JSON.stringify(%s))" % ((ROOT / 'docs/js/report.js').as_posix(), expr)
    return json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)


def test_age_bands():
    got = node("[3,5,6,7,8,9,10,11,12,13,18].map(a=>R.ageStatus(a))")
    assert got == ['out', 'out', 'caution', 'caution', 'ok', 'ok', 'ok', 'ok', 'caution', 'out', 'out']


def test_missing_and_odd_ages_are_not_accepted():
    got = node("[null,undefined,'',NaN,8.5,'abc'].map(a=>R.ageStatus(a))")
    assert got == ['missing'] * 6


def test_notes_per_band():
    assert node("R.ageNote({age:9})") == ''
    assert 'less reliable' in node("R.ageNote({age:6})") and 'Reversed letters' in node("R.ageNote({age:6})")
    assert 'less reliable' in node("R.ageNote({age:12})")
    assert 'aged 6 to 12' in node("R.ageNote({age:15})")


def test_page_and_rules_enforce_the_limit():
    page = (ROOT / 'docs/screening.html').read_text(encoding='utf-8')
    assert 'id="childage"' in page and 'min="6"' in page and 'max="12"' in page and 'required' in page
    rules = (ROOT / 'firestore.rules').read_text(encoding='utf-8')
    assert 'age >= 6' in rules and 'age <= 12' in rules
