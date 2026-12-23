import json, subprocess, os, sys
import numpy as np
HERE = os.path.dirname(__file__)
sys.path.insert(0, os.path.join(HERE, '..', 'python'))
import predict

def test_js_matches_python_preprocessing():
    subprocess.run([sys.executable, os.path.join(HERE, 'make_cases.py')], check=True, cwd=os.path.join(HERE, '..'))
    subprocess.run(['node', os.path.join(HERE, 'js_dump.js')], check=True)
    cases = json.load(open(os.path.join(HERE, 'cases.json')))
    js = json.load(open(os.path.join(HERE, 'js_out.json')))
    for c, t in zip(cases['images'], js['images']):
        g = np.array(c['data'], dtype='uint8').reshape(c['h'], c['w'])
        py = predict.prepare_image(g).flatten()
        # cv2 rounds to uint8 after resizing; JS keeps floats, so allow half a gray level
        assert np.abs(py - np.array(t)).max() < 1.0 / 255 + 1e-6
    for c, a in zip(cases['images'], js['images_auto']):
        if not c.get('structured'):
            continue
        g = np.array(c['data'], dtype='uint8').reshape(c['h'], c['w'])
        py = predict.prepare_image(g, 'auto').flatten()
        assert np.abs(py - np.array(a['t'])).max() < 1.0 / 255 + 1e-6
        assert a['flipped'] == bool(g[:2].mean() > 127)
    for seq, t in zip(cases['sequences'], js['sequences']):
        py = predict.prepare_sequence(seq).flatten()
        assert np.abs(py - np.array(t)).max() < 1e-4
    for seq, f in zip(cases['sequences'], js['features']):
        raw, z = predict.engineered_features(seq)
        assert np.allclose(raw, f['raw'], rtol=1e-9, atol=1e-9)
        assert np.abs(z.flatten() - np.array(f['z'])).max() < 1e-4

def test_outputs_are_valid_probabilities():
    cases = json.load(open(os.path.join(HERE, 'cases.json')))
    g = np.array(cases['images'][0]['data'], dtype='uint8').reshape(32, 32)
    p = predict.writing_probs(g)
    assert abs(p.sum() - 1) < 1e-4 and (p >= 0).all()
    r = predict.reading_prob(cases['sequences'][1])
    assert 0 <= r <= 1
    f = predict.fuse(float(p[1] + p[2]), r)
    assert 0 <= f <= 1

def test_onnx_models_match_keras_outputs():
    """Expected values were produced once by the saved Keras models (final CNN v3 and dual-input LSTM)."""
    cases = json.load(open(os.path.join(HERE, 'cases.json')))
    exp = json.load(open(os.path.join(HERE, 'fixtures', 'keras_expected.json')))
    for seq, e in zip(cases['sequences'], exp['lstm']):
        assert abs(predict.reading_prob(seq) - e) < 1e-5
    for c, e in zip(cases['images'], exp['cnn']):
        g = np.array(c['data'], dtype='uint8').reshape(c['h'], c['w'])
        assert np.abs(predict.writing_probs(g) - np.array(e)).max() < 1e-5

def test_features_reproduce_saved_scaler_on_a_hand_checked_example():
    # Three fixations: x goes 100 -> 80 -> 120, y 50 -> 50 -> 90, durations 200, 400, 300.
    rows = [[200, 100, 50], [400, 80, 50], [300, 120, 90]]
    raw, _ = predict.engineered_features(rows)
    amps = [20.0, (40 ** 2 + 40 ** 2) ** 0.5]
    assert raw[0] == 1 and abs(raw[1] - 1 / 3) < 1e-12
    assert abs(raw[2] - 300) < 1e-12 and abs(raw[3] - 100) < 1e-12          # std with ddof=1
    assert abs(raw[4] - sum(amps) / 3) < 1e-12
    assert abs(raw[5] - (amps[0] / 200 + amps[1] / 400) / 3) < 1e-12

def test_fusion_matches_saved_sklearn_model():
    import pandas as pd
    df = pd.read_csv(os.path.join(HERE, '..', 'models', 'final', 'simulated_paired_dataset_v2.csv'))
    import joblib, warnings
    warnings.simplefilter('ignore')
    lr = joblib.load(os.path.join(HERE, '..', 'models', 'final', 'fusion_logistic_regression_v2.pkl'))
    ref = lr.predict_proba(df[['P_writing', 'P_reading']].values)[:, 1]
    mine = np.array([predict.fuse(a, b) for a, b in zip(df.P_writing, df.P_reading)])
    assert np.abs(ref - mine).max() < 1e-9


def test_real_images_recovered_from_notebook_are_classified_correctly():
    """15 real training images, cropped back out of the notebook figure (approximate, 32x32).
    The final CNN has about 88% accuracy overall, so we allow one miss."""
    import cv2
    names = ['Normal', 'Reversal', 'Corrected']
    d = os.path.join(HERE, 'fixtures', 'real_approx')
    for mode in ('asis', 'auto'):
        right = 0
        for k, n in enumerate(names):
            for i in range(1, 6):
                g = cv2.imread(os.path.join(d, f'{n.lower()}_{i}.png'), cv2.IMREAD_GRAYSCALE)
                right += int(np.argmax(predict.writing_probs(g, mode)) == k)
        assert right >= 14, (mode, right)
