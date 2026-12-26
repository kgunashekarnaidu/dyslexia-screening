import glob, json, os, subprocess, tempfile
import cv2, numpy as np

HERE = os.path.dirname(__file__)
FIX = os.path.join(HERE, 'fixtures', 'gate')

def small(g):
    h, w = g.shape
    k = 128 / max(h, w)
    if k < 1:
        g = cv2.resize(g, (max(1, round(w * k)), max(1, round(h * k))), interpolation=cv2.INTER_AREA)
    return g

def verdicts(paths):
    items = []
    for p in paths:
        g = small(cv2.imread(p, 0))
        items.append({'w': int(g.shape[1]), 'h': int(g.shape[0]), 'data': g.flatten().tolist()})
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f:
        json.dump(items, f)
    out = subprocess.run(['node', os.path.join(HERE, 'gate_dump.js'), f.name], check=True, capture_output=True, text=True).stdout
    os.unlink(f.name)
    return json.loads(out)

def test_project_letters_pass():
    paths = sorted(glob.glob(os.path.join(FIX, 'pos', '*')))
    assert len(paths) == 33
    bad = [os.path.basename(p) for p, v in zip(paths, verdicts(paths)) if not v['ok']]
    assert not bad, bad

def test_photos_textures_and_words_are_rejected():
    paths = sorted(glob.glob(os.path.join(FIX, 'neg', '*')))
    assert len(paths) >= 25
    bad = [os.path.basename(p) for p, v in zip(paths, verdicts(paths)) if v['ok']]
    assert not bad, bad
