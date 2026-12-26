"""Rebuild docs/models/config.json from the scaler and fusion pickles.

Usage:  python tools/make_config.py models/final/lstm_scaler_v2.pkl models/final/fusion_logistic_regression_v2.pkl final models/final/lstm_engineered_scaler.pkl
The third argument is the label shown on the Screening page ("baseline" shows the demo-models notice).
The optional fourth argument is the scaler for the six engineered features (final model set only).
"""
import json, sys, joblib
sc = joblib.load(sys.argv[1]); fu = joblib.load(sys.argv[2]); version = sys.argv[3]
es = joblib.load(sys.argv[4]) if len(sys.argv) > 4 else None
desc = {"baseline": "Baseline CNN (87.28% test accuracy), single-input LSTM (73.8% 5-fold CV), fusion trained on simulated pairing (95.0%).",
        "final": "CNN v3 (87.6% on the test set, 88.4% over 12 runs), dual-input LSTM (79.0% subject-independent), fusion trained on simulated pairing (93.0%)."}
cfg = {"model_version": version, "description": desc.get(version, version),
       "cnn": {"file": "models/cnn.onnx", "size": 32, "classes": ["Normal", "Reversal", "Corrected"], "writing_score": "P(Reversal)+P(Corrected)"},
       "lstm": {"file": "models/lstm.onnx", "max_len": 635, "columns": ["duration_ms", "fix_x", "fix_y", "disp_x", "disp_y"],
                "scaler_mean": sc.mean_.tolist(), "scaler_scale": sc.scale_.tolist()},
       "fusion": {"coef": fu.coef_[0].tolist(), "intercept": float(fu.intercept_[0])}}
if es is not None:
    cfg["lstm"]["eng_features"] = ["regression_count", "regression_rate", "mean_fixation_duration", "fixation_duration_std", "mean_saccade_amplitude", "saccade_velocity_mean"]
    cfg["lstm"]["eng_scaler_mean"] = es.mean_.tolist(); cfg["lstm"]["eng_scaler_scale"] = es.scale_.tolist()
cfg["gate"] = {"file": "models/letter_gate.onnx", "threshold": 0.15, "note": "Small letter-or-not model. Trained on synthetic letters and non-letters, tested on real project letters."}
json.dump(cfg, open('docs/models/config.json', 'w'), indent=1)
print('wrote docs/models/config.json')
