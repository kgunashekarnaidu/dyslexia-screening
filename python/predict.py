"""Reference implementation used by the tests. Mirrors docs/js/core.js and the training pipeline."""
import json, os
import numpy as np
import cv2
import onnxruntime as ort

ROOT = os.path.join(os.path.dirname(__file__), '..', 'docs')
CFG = json.load(open(os.path.join(ROOT, 'models', 'config.json')))

_cnn = ort.InferenceSession(os.path.join(ROOT, CFG['cnn']['file']))
_lstm = ort.InferenceSession(os.path.join(ROOT, CFG['lstm']['file']))

def has_light_background(img01):
    """Border ring brighter than half: the picture is dark strokes on a light page."""
    ring = np.concatenate([img01[:2].ravel(), img01[-2:].ravel(), img01[2:-2, :2].ravel(), img01[2:-2, -2:].ravel()])
    return ring.mean() > 0.5

def prepare_image(gray_uint8, mode='asis'):
    """mode: 'auto' flips light backgrounds, 'asis' leaves the image alone, 'invert' always flips.
    Training images are mostly white strokes on black, so 'asis' is the training convention."""
    if mode is True: mode = 'invert'
    if mode is False or mode is None: mode = 'asis'
    s = CFG['cnn']['size']
    img = cv2.resize(gray_uint8, (s, s)).astype('float32') / 255.0   # same as training
    if mode == 'invert' or (mode == 'auto' and has_light_background(img)):
        img = 1.0 - img
    return img.reshape(1, s, s, 1)

def prepare_sequence(rows):
    c = CFG['lstm']
    rows = np.asarray(rows, dtype='float32')[: c['max_len']]
    scaled = (rows - np.array(c['scaler_mean'], dtype='float32')) / np.array(c['scaler_scale'], dtype='float32')
    out = np.zeros((1, c['max_len'], len(c['columns'])), dtype='float32')
    out[0, : len(scaled)] = scaled
    return out

def engineered_features(rows):
    """Six features from the whole recording: regression count and rate, mean and std (ddof=1) of fixation
    duration, mean fixation-to-fixation distance (sum / N) and mean distance per previous-fixation duration."""
    c = CFG['lstm']
    r = np.asarray(rows, dtype='float64')
    d, x, y = r[:, 0], r[:, 1], r[:, 2]
    n = len(r)
    dx = np.diff(x); amp = np.hypot(dx, np.diff(y))
    reg = int((dx < 0).sum())
    raw = np.array([reg, reg / n, d.mean(), d.std(ddof=1), amp.sum() / n, (amp / d[:-1]).sum() / n])
    z = (raw - np.array(c['eng_scaler_mean'])) / np.array(c['eng_scaler_scale'])
    return raw, z.astype('float32').reshape(1, 6)

def writing_probs(gray_uint8, mode='asis'):
    return _cnn.run(None, {_cnn.get_inputs()[0].name: prepare_image(gray_uint8, mode)})[0][0]

def reading_prob(rows):
    feed = {'seq_input': prepare_sequence(rows), 'eng_input': engineered_features(rows)[1]}
    return float(_lstm.run(None, feed)[0][0][0])

def fuse(p_writing, p_reading):
    f = CFG['fusion']
    z = f['coef'][0] * p_writing + f['coef'][1] * p_reading + f['intercept']
    return float(1 / (1 + np.exp(-z)))
