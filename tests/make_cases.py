"""Create fixed test inputs shared by the Python and JavaScript tests (synthetic, for parity checks only)."""
import numpy as np, json
rng = np.random.default_rng(7)
cases = {"images": [], "sequences": []}
for (h, w) in [(32, 32), (57, 41), (120, 90)]:
    img = (rng.random((h, w)) * 255).astype('uint8')
    cases["images"].append({"h": h, "w": w, "data": img.flatten().tolist()})
for n in [40, 300, 635, 700]:
    seq = np.column_stack([rng.uniform(100, 900, n), rng.uniform(0, 1500, n), rng.uniform(0, 900, n),
                           rng.normal(0, 1, n), rng.normal(0, 1, n)])
    cases["sequences"].append(seq.tolist())
# structured letters on dark and light backgrounds, so the auto-polarity decision is not borderline
for bg,fg in [(10,240),(245,20)]:
    img=np.full((50,60),bg,'uint8'); img[8:42,26:34]=fg; img[8:16,14:46]=fg
    cases["images"].append({"h":50,"w":60,"data":img.flatten().tolist(),"structured":True})
json.dump(cases, open('tests/cases.json', 'w'))
