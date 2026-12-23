"""Rebuild docs/models/config.json from the scaler and fusion pickles.

Usage:  python tools/make_config.py models/lstm_scaler.pkl models/fusion_logistic_regression.pkl baseline
The last argument is the label shown on the Screening page ("baseline" shows the demo-models notice).
"""
import json, sys, joblib
sc = joblib.load(sys.argv[1]); fu = joblib.load(sys.argv[2]); version = sys.argv[3]
desc = {"baseline": "Baseline CNN (87.28% test accuracy), single-input LSTM (73.8% 5-fold CV), fusion trained on simulated pairing (95.0%).",
        "final": "CNN v3 (87.9% over six runs), dual-input LSTM (79.0% subject-independent), fusion trained on simulated pairing (93.0%)."}
cfg = {"model_version": version, "description": desc.get(version, version),
       "cnn": {"file": "models/cnn.onnx", "size": 32, "classes": ["Normal", "Reversal", "Corrected"], "writing_score": "P(Reversal)+P(Corrected)"},
       "lstm": {"file": "models/lstm.onnx", "max_len": 635, "columns": ["duration_ms", "fix_x", "fix_y", "disp_x", "disp_y"],
                "scaler_mean": sc.mean_.tolist(), "scaler_scale": sc.scale_.tolist()},
       "fusion": {"coef": fu.coef_[0].tolist(), "intercept": float(fu.intercept_[0])}}
json.dump(cfg, open('docs/models/config.json', 'w'), indent=1)
print('wrote docs/models/config.json')
