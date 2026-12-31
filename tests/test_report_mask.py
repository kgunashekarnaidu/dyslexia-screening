"""Names and codes must be hidden in anything that leaves the app (email text, masked report, masked file name)."""
import json, subprocess, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent

def dump():
    r = subprocess.run(['node', str(ROOT / 'tests' / 'report_dump.js')], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)

def test_mask_helpers():
    d = dump()
    assert d['codes'] == ['XXXX013', 'XXXX14', 'XXXX345', 'XXXX', 'not given', 'not given']
    assert d['names'] == ['R*** K***', 'R***', 'R*** K*** N***', 'not given', 'not given']

def test_masked_copy_hides_identifiers():
    d = dump()
    for key in ('masked_text', 'masked_html', 'file_masked'):
        assert 'Ravi' not in d[key] and 'Kumar' not in d[key] and 'Naidu' not in d[key], key
        assert 'C-013' not in d[key], key
    assert 'XXXX013' in d['masked_text'] and 'R*** K*** N***' in d['masked_text']

def test_full_copy_shows_identifiers():
    d = dump()
    assert 'Ravi Kumar Naidu' in d['full_html'] and 'C-013' in d['full_html']
    assert 'Ravi Kumar Naidu' in d['full_text'] and 'C-013' in d['file_full']

def test_report_number_is_stable():
    d = dump()
    assert d['no1'] == d['no2'] and d['no1'].startswith('DRS-20261230-')

def test_next_step_follows_the_bands():
    s = dump()['steps']
    assert 'Repeat the screening' in s[2] and 'No warning signs' in s[0] and 'class teacher' in s[3]
    assert 'class teacher' in s[1] or 'Repeat' in s[1]

def test_note_is_left_out_of_masked_copy():
    d = dump()
    assert 'Class 4B' not in d['masked_html'] and 'Class 4B' not in d['masked_text']
    assert 'Class 4B' in d['full_html']


def test_time_and_screener_are_shown():
    import os
    env = dict(os.environ, TZ='Asia/Kolkata')
    r = subprocess.run(['node', str(ROOT / 'tests' / 'report_dump.js')], capture_output=True, text=True, check=True, env=env)
    d = json.loads(r.stdout)
    assert d['ldate'] == '2026-12-30' and d['ltime'] == '15:30'
    assert '3:30' in d['stamp'] and '30 December 2026' in d['stamp']
    for key in ('masked_text', 'full_text', 'full_html', 'masked_html'):
        assert 'Ms. Anitha' in d[key], key
    assert 'ZP High School' in d['masked_text'] and 'Date and time' in d['masked_text']
