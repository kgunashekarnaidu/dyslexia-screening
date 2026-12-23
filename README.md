# Dyslexia Risk Screening: hybrid CNN-LSTM website

A static website that runs a handwriting CNN and an eye-tracking LSTM in the browser and combines their scores with a logistic regression layer. It is a research prototype from a final-year project at Godavari Institute of Engineering and Technology. It does not diagnose anything.

Live site: set this after deploying, for example `https://<your-username>.github.io/<repo-name>/`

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

## Replace the baseline models with the final ones
1. `python tools/export_to_onnx.py models/cnn_v3.keras docs/models/cnn.onnx`
2. `python tools/export_to_onnx.py models/lstm_final.keras docs/models/lstm.onnx`
3. `python tools/make_config.py models/<scaler>.pkl models/<fusion>.pkl final`
4. Run the tests, then push. The "demo models" notice on the Screening page disappears when the label is not `baseline`.

The dual-input LSTM also needs the six engineered features computed in the browser. Add that function to `docs/js/core.js` and a matching one to `python/predict.py`, with a parity test.

## Data
- Handwriting: Isa et al. dyslexia handwriting dataset (Kaggle).
- Eye tracking: ETDD70, Dostalova et al., SISAP 2024 (Zenodo).
