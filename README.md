# Dyslexia Risk Screening: hybrid CNN-LSTM website

A static website that runs a handwriting CNN and an eye-tracking LSTM in the browser and combines their scores with a logistic regression layer. It is a research prototype from a final-year project at Godavari Institute of Engineering and Technology. It does not diagnose anything.

Live site: https://kgunashekarnaidu.github.io/dyslexia-screening/

## Run it on your computer
```bash
cd docs
python -m http.server 8000
# open http://localhost:8000
```
Or with Docker: `docker build -t dyslexia-site . && docker run -p 8080:8080 dyslexia-site`

## Run the tests
```bash
pip install -r requirements.txt
python -m pytest -q tests
```
The tests include 15 real training images (approximate crops recovered from the notebook figure). They check that the browser preprocessing matches the Python and OpenCV version used in training, that the fusion maths matches the saved scikit-learn model, and that the ONNX models give valid outputs.

## Deploy for free on GitHub Pages
1. Create a new public repository on GitHub and push this folder to the `main` branch.
2. In the repository go to Settings, then Pages, and set Source to **GitHub Actions**.
3. Open the Actions tab. The `deploy-site` workflow runs on every push to `main`. When it turns green, the site is live.

## Folder map
| Path | What it is |
|---|---|
| `docs/` | The website. This is the folder that gets published. |
| `docs/models/` | ONNX models and `config.json` (scaler values, fusion weights, model label). |
| `docs/js/core.js` | Image and sequence preprocessing plus scoring. Shared by the browser and the tests. |
| `docs/vendor/` | ONNX Runtime Web, included so the site does not need a CDN. |
| `python/predict.py` | Reference implementation used by the tests. |
| `models/` | Original `.keras` and `.pkl` files from training. |
| `tools/` | Scripts to convert new models and rebuild `config.json`. |
| `make_pages.py` | Regenerates the six HTML pages. Edit text there, then run `python make_pages.py`. |

## Model set
The site runs the final models: CNN v3 (no rotation) and the dual-input LSTM with its six engineered features. To rebuild them from the `.keras` and `.pkl` files in `models/final/`:
1. `python tools/export_to_onnx.py models/final/cnn_v3_no_rotation.keras docs/models/cnn.onnx`
2. `python tools/export_to_onnx.py models/final/lstm_dual_input_final.keras docs/models/lstm.onnx`
3. `python tools/make_config.py models/final/lstm_scaler_v2.pkl models/final/fusion_logistic_regression_v2.pkl final models/final/lstm_engineered_scaler.pkl`
4. `pytest tests`

The six features are computed from the fixation file in `docs/js/core.js` (`engineeredFeatures`) and `python/predict.py`. They follow `compute_engineered_features` in `notebooks/02_lstm_and_eda.ipynb` (cell 58). On all 210 ETDD70 recordings the site's values match the notebook function to 1e-13 and reproduce the saved scaler. The site differs from the notebook only on invalid files: it rejects a recording with fewer than 2 fixations or a duration of zero or less, where the notebook returns zeros or skips that row.

The notebooks in `notebooks/` have their outputs cleared. They hold the training code for the CNN, the dual-input LSTM, GroupKFold, the eye-tracking baselines (SVM, Random Forest, MLP, XGBoost) and fusion v2. Notebook 04 holds the six-run CNN v3 average and the handwriting baselines.

The old baseline files are still in `models/` for comparison.

## Data
- Handwriting: Isa et al. dyslexia handwriting dataset (Kaggle).
- Eye tracking: ETDD70, Dostalova et al., SISAP 2024 (Zenodo).

## History and saved reports

The Screening page can save a result (code, age, note, scores) and the History page lists, reopens, exports and deletes saved results. Each report can be downloaded as a PDF. Saving works in this browser straight away. For an online account with login, follow FIREBASE_SETUP.md (free Spark plan).


## Input checks on the Screening page

The CNN has three answers only (Normal, Reversal, Corrected), so it would score any picture. The site therefore checks inputs first. None of these checks changes the paper CNN or its reported accuracy.

- Picture rules (docs/js/core.js, letterCheck): rejects blank pictures, photos and textures, words and lines of text, and pictures with marks to the edges. Tests: tests/test_letter_gate.py.
- Small letter-or-not model (docs/models/letter_gate.onnx): trained on synthetic letters against non-letters, tested on the project's real letters. Code: tools/letter_gate. Tests: tests/test_gatekeeper.py.
- Low-confidence flag: letters where the CNN's top answer is below 60% are listed on the result page. This flag only informs. It was a weak signal on its own (AUROC about 0.78 on real letters against non-letters).
- Eye-tracking recording check (core.js, eyeCheck): rejects files that cannot be a reading recording, and warns about unusual ones. All 70 ETDD70 T4 recordings pass. Tests: tests/test_eye_gate.py.
- Tried and not used: Mahalanobis distance on the CNN features and an autoencoder, both fitted on synthetic letters. They did not separate real letters from non-letters.
