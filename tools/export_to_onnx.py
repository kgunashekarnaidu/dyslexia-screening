"""Convert a trained .keras model to ONNX for the website.

Usage:
    pip install tensorflow-cpu tf2onnx
    python tools/export_to_onnx.py models/cnn_v3.keras docs/models/cnn.onnx

Check the result with tests/test_parity.py before publishing.
"""
import os, subprocess, sys, tempfile
import tensorflow as tf

src, dst = sys.argv[1], sys.argv[2]
model = tf.keras.models.load_model(src, compile=False)
with tempfile.TemporaryDirectory() as tmp:
    model.export(os.path.join(tmp, 'sm'), format='tf_saved_model')
    subprocess.run([sys.executable, '-m', 'tf2onnx.convert', '--saved-model', os.path.join(tmp, 'sm'),
                    '--output', dst, '--opset', '17'], check=True)
print('wrote', dst)
