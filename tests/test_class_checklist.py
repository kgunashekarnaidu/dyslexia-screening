"""Class view, the ten-question checklist and the re-screen reminder."""
import json, re, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def node(js):
    code = "const R=require('%s'),C=require('%s');%s" % ((ROOT / 'docs/js/report.js').as_posix(), (ROOT / 'docs/js/classview.js').as_posix(), js)
    return json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True, env={'TZ': 'Asia/Kolkata', 'PATH': '/usr/bin:/usr/local/bin:/bin'}).stdout)


def test_page_questions_match_the_report_questions():
    src = (ROOT / 'make_pages.py').read_text(encoding='utf-8')
    page = eval(re.search(r'^QUIZ_QUESTIONS = (\[.*?\])$', src, re.M).group(1))
    assert page == node("console.log(JSON.stringify(R.QUIZ))") and len(page) == 10


def test_checklist_bands():
    got = node("console.log(JSON.stringify(['1111110000','1110000000','1000000000','1111------','----------','1-0-------','abc'].map(q=>{const i=R.quizInfo({quiz:q});return i&&i.band})))")
    assert got == ['many', 'some', 'few', 'partial', None, 'partial', None]


def test_checklist_only_changes_next_step_when_many_signs():
    base = node("console.log(JSON.stringify(R.nextStep({pw:.2,pr:null,fz:null})))")
    few = node("console.log(JSON.stringify(R.nextStep({pw:.2,pr:null,fz:null,quiz:'1000000000'})))")
    many = node("console.log(JSON.stringify(R.nextStep({pw:.2,pr:null,fz:null,quiz:'1111110000'})))")
    assert few == base and many.startswith(base) and 'speak to the teacher' in many


def test_rescreen_date_and_calendar_file():
    f = node("console.log(JSON.stringify([R.followUp({createdAt:Date.UTC(2026,11,31,6),pw:.7}).ymd,R.followUp({createdAt:Date.UTC(2026,7,31,6),pw:.1}).ymd,R.followUp({createdAt:Date.UTC(2026,11,31,6),pw:.7}).months,R.followUp({createdAt:Date.UTC(2026,11,31,6),pw:.1}).months]))")
    assert f == ['2027-03-31', '2027-02-28', 3, 6]       # 31 Aug + 6 months clamps to the end of February
    ics = node("console.log(JSON.stringify(R.icsText({createdAt:Date.UTC(2026,11,31,6),pw:.7,code:'C-013',childName:'Ravi Kumar'})))")
    assert 'XXXX013' in ics and 'Ravi' not in ics and 'C-013' not in ics
    assert ics.startswith('BEGIN:VCALENDAR\r\n') and 'DTSTART;VALUE=DATE:20270331' in ics and 'BEGIN:VALARM' in ics


def test_class_view_uses_latest_screening_per_child():
    out = node("""
const base={pr:null,fz:null,sex:'Male',age:9};
const rows=[
 Object.assign({},base,{id:'a1',code:'C-1',className:'4B',pw:.2,createdAt:1000}),
 Object.assign({},base,{id:'a2',code:'c-1',className:'4B',pw:.8,createdAt:2000}),
 Object.assign({},base,{id:'b1',code:'C-2',className:'4B',pw:.5,createdAt:1500}),
 Object.assign({},base,{id:'c1',code:'C-3',className:'5A',pw:.1,createdAt:1500}),
 Object.assign({},base,{id:'d1',code:'C-4',pw:.45,createdAt:1500})];
console.log(JSON.stringify({names:C.classNames(rows),b:C.pick(rows,'4B').map(r=>r.id),all:C.pick(rows,'__all').length,none:C.pick(rows,'').map(r=>r.id),cnt:C.counts(C.pick(rows,'4B'))}))""")
    assert out['names'] == ['4B', '5A', ''] and out['b'] == ['a2', 'b1'] and out['all'] == 4 and out['none'] == ['d1']
    assert out['cnt']['n'] == 2 and out['cnt']['high'] == 1 and out['cnt']['mid'] == 1


def test_class_summary_pdf_builds_and_masks():
    ok = node("""
const J=require('%s');globalThis.jspdf=J.jsPDF?J:{jsPDF:J.jspdf?J.jspdf.jsPDF:J};
const rows=[{id:'1',code:'C-013',childName:'Ravi Kumar',className:'4B',organisation:'ZP School',age:9,pw:.8,pr:null,fz:null,createdAt:Date.now()-1e10,quiz:'1111111000'}];
const d=C.buildPdf(rows,'4B',true);console.log(JSON.stringify({pages:d.getNumberOfPages(),file:C.fileName('4B',true)}))""" % (ROOT / 'docs/vendor/jspdf.umd.min.js').as_posix())
    assert ok['pages'] >= 1 and ok['file'].startswith('class-summary-4B-')


def test_rules_and_store_accept_the_new_fields():
    rules = (ROOT / 'firestore.rules').read_text(encoding='utf-8')
    assert 'className' in rules and 'quiz' in rules and 'quiz.size() == 10' in rules
    store = (ROOT / 'docs/js/store.js').read_text(encoding='utf-8')
    assert 'o.className' in store and 'o.quiz' in store


def test_scores_that_disagree_are_called_uncertain():
    out = node("""
const a=R.summarise(.648,.041,.293).verdict, b=R.nextStep({pw:.648,pr:.041,fz:.293}), c=R.summarise(.1,.2,.1).verdict, d=R.summarise(.9,.1,.7).verdict;
console.log(JSON.stringify({a, b, c, d, band:R.band({pw:.648,pr:.041,fz:.293}), months:R.followUp({createdAt:Date.UTC(2026,11,31,6),pw:.648,pr:.041,fz:.293}).months,
 plain:R.isSplit({pw:.1,pr:.2,fz:.1}), highcombined:R.isSplit({pw:.9,pr:.1,fz:.7}), single:R.isSplit({pw:.9,pr:null,fz:null})}))""")
    assert 'disagree' in out['a'] and 'uncertain' in out['a'] and 'opposite directions' in out['b']
    assert out['band'] == 'mid' and out['months'] == 3
    assert 'raises no flag' in out['c'] and 'above 50%' in out['d']            # normal cases keep their wording
    assert out['plain'] is False and out['highcombined'] is False and out['single'] is False


def test_class_view_marks_ages_outside_the_range():
    out = node("""
const rows=[{id:'1',code:'A',className:'4B',age:9,pw:.2,createdAt:1},{id:'2',code:'B',className:'4B',age:15,pw:.7,createdAt:1},{id:'3',code:'C',className:'4B',age:null,pw:.1,createdAt:1}];
console.log(JSON.stringify({oor:C.counts(C.pick(rows,'4B')).oor, html:C.html(rows,'4B',false).includes('Outside 6 to 12')}))""")
    assert out == {'oor': 1, 'html': True}                  # age 15 is marked, age 9 is fine, a missing age is not counted as outside
