import glob, json, os, sys
import cv2, numpy as np, onnxruntime as ort

HERE = os.path.dirname(__file__)
sys.path.insert(0, os.path.join(HERE, '..', 'python'))
import predict

CFG = json.load(open(os.path.join(HERE, '..', 'docs', 'models', 'config.json')))['gate']
SESS = ort.InferenceSession(os.path.join(HERE, '..', 'docs', CFG['file']))

def p_letter(path):
    t = predict.prepare_image(cv2.imread(path, 0), 'auto').reshape(1, 32, 32, 1).astype(np.float32)
    return float(SESS.run(None, {SESS.get_inputs()[0].name: t})[0][0, 0])

def test_real_project_letters_are_kept():
    paths = sorted(glob.glob(os.path.join(HERE, 'fixtures', 'gate', 'pos', '*')))
    low = [(os.path.basename(p), round(p_letter(p), 3)) for p in paths if p_letter(p) < CFG['threshold']]
    assert not low, low

def test_most_photos_and_textures_are_flagged():
    paths = sorted(glob.glob(os.path.join(HERE, 'fixtures', 'gate', 'neg', '*.png')))
    flagged = sum(p_letter(p) < CFG['threshold'] for p in paths)
    assert flagged / len(paths) >= 0.8, (flagged, len(paths))
