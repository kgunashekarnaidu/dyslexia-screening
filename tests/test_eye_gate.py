import json, os, subprocess, tempfile, glob
import numpy as np

HERE = os.path.dirname(__file__)
COLS = 'duration_ms,fix_x,fix_y,disp_x,disp_y'

def verdicts(files):
    out = subprocess.run(['node', os.path.join(HERE, 'eye_dump.js')] + files, check=True, capture_output=True, text=True).stdout
    return json.loads(out)

def write(rows, d, name):
    p = os.path.join(d, name)
    with open(p, 'w') as f:
        f.write(COLS + '\n')
        for r in rows: f.write(','.join('%.4f' % v for v in r) + '\n')
    return p

def junk(rng):
    n = 200
    return {
        'uniform': np.c_[rng.uniform(50, 500, n), rng.uniform(0, 1900, n), rng.uniform(0, 1000, n), rng.uniform(0, 2, n), rng.uniform(0, 2, n)],
        'normal': np.c_[rng.normal(300, 100, n).clip(60), rng.normal(800, 300, n), rng.normal(450, 200, n), rng.normal(.7, .4, n).clip(0), rng.normal(.7, .4, n).clip(0)],
        'one_spot': np.c_[np.full(n, 300.), np.full(n, 500.), np.full(n, 400.), np.full(n, .5), np.full(n, .5)],
        'slow_ramp': np.c_[np.linspace(100, 5000, n), np.linspace(0, 1900, n), np.linspace(0, 1000, n), np.full(n, 1.), np.full(n, 1.)],
        'fractions': np.c_[rng.uniform(100, 400, n), rng.uniform(0, 1, n), rng.uniform(0, 1, n), rng.uniform(0, 1, n), rng.uniform(0, 1, n)],
        'tiny_durations': np.c_[rng.uniform(1, 5, n), rng.uniform(100, 1500, n), rng.uniform(198, 750, n), rng.uniform(0, 2, n), rng.uniform(0, 2, n)],
        'ten_rows': np.c_[rng.uniform(150, 400, 10), rng.uniform(100, 1500, 10), rng.uniform(198, 750, 10), rng.uniform(0, 2, 10), rng.uniform(0, 2, 10)],
    }

def test_real_recordings_pass_without_rejection():
    files = sorted(glob.glob(os.path.join(HERE, 'fixtures', 'eye', '*.csv')))
    assert len(files) >= 8
    for f, v in zip(files, verdicts(files)):
        assert not v.get('error') and not v['reject'], (f, v)

def test_made_up_recordings_are_rejected():
    rng = np.random.default_rng(0)
    with tempfile.TemporaryDirectory() as d:
        j = junk(rng); files = [write(r, d, k + '.csv') for k, r in j.items()]
        for k, v in zip(j, verdicts(files)):
            assert v['reject'], (k, v)
