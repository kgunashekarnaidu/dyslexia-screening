# Project plan: from model to a website that stays up until graduation

Goal: a free, always-on website for the hybrid CNN-LSTM dyslexia screening project, with every cost at zero.

## Design decisions
| Decision | Choice | Reason |
|---|---|---|
| Where the models run | In the visitor's browser (ONNX Runtime Web) | No server means nothing to sleep, expire or pay for. Uploads never leave the device. |
| Website host | GitHub Pages | Free, no sleeping, no expiry while the repo exists. |
| Backend | None | The conversion test passed (see below), so the fallback API is not needed. |
| Code and history | GitHub, public repo | Free, and the site can be redeployed from it anywhere. |
| Tests | pytest + GitHub Actions, run on every push and every Monday | Catches a broken dependency early. |
| Backup | Docker image and a local run command | Works offline for the viva. |

## Conversion test (done)
- CNN to ONNX: maximum difference from Keras 3.9e-12.
- LSTM with masking to ONNX, on padded sequences: maximum difference 6e-8.
- Browser preprocessing matches the training pipeline (OpenCV resize and scaling), and the fusion maths matches the saved scikit-learn model. Both are covered by `tests/`.
- A headless Chrome run on the Screening page gave the same scores as the Python reference.

## Phases and status
| Phase | Work | Status |
|---|---|---|
| 1 | Load the saved models, test conversion | Done |
| 2 | Shared preprocessing code, Python reference, parity tests | Done |
| 3 | Six-page website, screening demo | Done |
| 4 | GitHub repo, test workflow, Pages workflow, Dockerfile | Files ready. You create the repo and push. |
| 5 | Swap in the final models (CNN v3, dual-input LSTM, matching scaler and fusion) | Done. Features recovered from the data, parity checked against Keras on all 210 recordings. |
| 6 | Real sample inputs on the demo page | Waiting on a few real files, see `samples/README.md` |
| 7 | Project report, demo video, viva slides | Not started |

## What is still open
1. A handful of real handwriting sample files from the Isa dataset for the demo page (the archive is password protected).
2. Done: `notebooks/04_cnn_v3_runs_and_baselines.ipynb` reproduces the CNN v3 average over 12 runs (88.41%, std 0.71) and the handwriting baselines (Linear SVM 69.8%, MLP 85.6%, Random Forest 86.6%, XGBoost 87.1%). The paper and site use these numbers.
3. Fusion v2 used scores from the final LSTM, which was trained on all 210 sequences, so its 93.0% is partly in-sample. The paper calls it a feasibility result.

## Handwriting colours (resolved)
The training images are mostly white strokes on a black background, and a few are black on white (seen in the notebook figures). On 15 real images recovered from the notebook figure, the baseline CNN got 15 of 15 right with the training colours and 7 of 15 with the colours flipped. The site now detects a light background and flips the picture by default, and the user can override it. Still unchecked: whether picture colour correlates with class in the dataset. A quick count of border brightness per class in the Kaggle notebook would settle it.

## Keeping it alive until graduation
- Pinned runtime: `docs/vendor/` holds ONNX Runtime Web, so the site does not depend on a CDN.
- Monthly, five minutes: open the site, run a sample, check the Actions tab is green.
- Keep the repo public and keep a local copy of the whole folder.
- If GitHub Pages ever changes its terms, the same `docs/` folder works on Netlify, Vercel or Cloudflare Pages.
