# Dyslexia Risk Screening: hybrid CNN-LSTM website

A static website that runs a handwriting CNN and an eye-tracking LSTM in the browser and combines their scores with a logistic regression layer. It started as a final-year project at Godavari Institute of Engineering and Technology and is built as a product: Home, Screening and History. It is a screening aid and does not diagnose anything.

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
| `make_pages.py` | Regenerates the site pages in `docs/` and the project pages in `project-material/`. Edit text there, then run `python make_pages.py`. |
| `project-material/` | How it works, Results, Limitations, Next steps and Team pages, with the figures. They are for the slides and the project report and are not published with the site. Open them in a browser straight from the folder. |
| `docs/js/report.js` | Builds the report (screen, print and PDF), the masked name and code, and the email text. |
| `docs/js/share.js` | The "Send a soft copy" box: Gmail, other mail app, Share PDF, Download PDF. |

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

The Screening page can save a result (code, optional name and sex, age, note, scores) and the History page lists, reopens, exports and deletes saved results. Each report can be downloaded as a PDF. Saving works in this browser straight away. For an online account with login, follow FIREBASE_SETUP.md (free Spark plan).


## Input checks on the Screening page

The CNN has three answers only (Normal, Reversal, Corrected), so it would score any picture. The site therefore checks inputs first. None of these checks changes the paper CNN or its reported accuracy.

- Picture rules (docs/js/core.js, letterCheck): rejects blank pictures, photos and textures, words and lines of text, and pictures with marks to the edges. Tests: tests/test_letter_gate.py.
- Small letter-or-not model (docs/models/letter_gate.onnx): trained on synthetic letters against non-letters, tested on the project's real letters. Code: tools/letter_gate. Tests: tests/test_gatekeeper.py.
- Low-confidence flag: letters where the CNN's top answer is below 60% are listed on the result page. This flag only informs. It was a weak signal on its own (AUROC about 0.78 on real letters against non-letters).
- Eye-tracking recording check (core.js, eyeCheck): rejects files that cannot be a reading recording, and warns about unusual ones. All 70 ETDD70 T4 recordings pass. Tests: tests/test_eye_gate.py.
- Tried and not used: Mahalanobis distance on the CNN features and an autoencoder, both fitted on synthetic letters. They did not separate real letters from non-letters.


## Child details, masking and sending a report

The Screening form takes an optional child name, a child code, age, sex and a note. Each report has a report number (it is worked out from the save time, so it never has to be stored) and a line for a reviewer to sign.

Names and codes are masked the way a bank statement masks an account number: a name becomes `R*** K***` and the code `C-013` becomes `XXXX013`. The History list, the CSV export, the email text and the PDF made from the "Send a soft copy" box are masked unless the person turns that off. The report on the Screening page and the History page, and the Download PDF button next to it, show the full details.

The site has no mail server, so it cannot send mail by itself. "Open in Gmail" and "Other mail app" open a message that is already written. "Share PDF" attaches the PDF on phones that can share files. On a computer the PDF has to be attached by hand. To send mail with the PDF attached automatically, a small server is needed (for example the Firebase "Trigger Email" extension, which needs the Blaze plan, or a service such as EmailJS).

Name and sex are the only fields added to the saved record, and only when they are filled in. They must also be in the Firestore rules (`firestore.rules`), so publish those rules before saving a name.

Tests for this: `tests/test_report_mask.py`, `tests/test_site.py`.
