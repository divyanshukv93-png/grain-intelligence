import io
import os
import threading
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

MODEL_DIR = Path(__file__).resolve().parent / "models"
MODEL_PATH = Path(
    os.environ.get(
        "GRAIN_DISEASE_MODEL_PATH",
        str(MODEL_DIR / "cyberleaf.tflite"),
    )
)
LABELS_PATH = MODEL_DIR / "labels.txt"

CROP_PREFIX = {
    "Wheat": "wheat_",
    "Rice": "rice_",
    "Maize": "corn_",
}

_model = None
_input_details = None
_output_details = None
_labels = None
_model_lock = threading.Lock()


def _load_model():
    global _model, _input_details, _output_details, _labels

    if _model is not None:
        return

    with _model_lock:
        if _model is not None:
            return

        if not MODEL_PATH.is_file():
            raise FileNotFoundError(f"Model not found: {MODEL_PATH}")

        labels = [
            line.strip()
            for line in LABELS_PATH.read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]

        if len(labels) != 11:
            raise RuntimeError(f"Expected 11 labels, got {len(labels)}")

        if len(set(labels)) != len(labels):
            raise RuntimeError("Duplicate model labels detected.")

        try:
            from ai_edge_litert.interpreter import Interpreter
        except ImportError as exc:
            raise RuntimeError("LiteRT is not installed.") from exc

        interpreter = Interpreter(
            model_path=str(MODEL_PATH),
            num_threads=2,
        )
        interpreter.allocate_tensors()

        input_details = interpreter.get_input_details()[0]
        output_details = interpreter.get_output_details()[0]

        if tuple(input_details["shape"]) != (1, 224, 224, 3):
            raise RuntimeError("Unexpected model input dimensions.")

        if input_details["dtype"] != np.float32:
            raise RuntimeError("Unexpected model input dtype.")

        if tuple(output_details["shape"]) != (1, 11):
            raise RuntimeError("Unexpected model output dimensions.")

        if output_details["dtype"] != np.float32:
            raise RuntimeError("Unexpected model output dtype.")

        _model = interpreter
        _input_details = input_details
        _output_details = output_details
        _labels = labels

        print(f"[disease-detection] Loaded {MODEL_PATH.name}")


def _read_probabilities(image):
    _load_model()

    tensor = np.asarray(image, dtype=np.float32)[None, ...]

    with _model_lock:
        _model.set_tensor(_input_details["index"], tensor)
        _model.invoke()
        output = _model.get_tensor(_output_details["index"])

    scores = np.asarray(output, dtype=np.float32).reshape(-1)

    if scores.size != len(_labels):
        raise RuntimeError("Unexpected prediction count.")

    if not np.all(np.isfinite(scores)):
        raise RuntimeError("Model produced non-finite scores.")

    if np.any(scores < 0) or np.any(scores > 1):
        raise RuntimeError("Model produced invalid probability scores.")

    total = float(scores.sum())

    if total <= 0 or abs(total - 1.0) > 0.02:
        raise RuntimeError("Model output does not resemble softmax probabilities.")

    return scores


def _image_checks(data):
    image_array = cv2.imdecode(
        np.frombuffer(data, dtype=np.uint8),
        cv2.IMREAD_COLOR,
    )

    if image_array is None:
        raise ValueError("Not a readable image.")

    height, width = image_array.shape[:2]
    gray = cv2.cvtColor(image_array, cv2.COLOR_BGR2GRAY)

    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(gray.mean())

    usable = (
        width >= 224
        and height >= 224
        and sharpness > 50
        and 40 < brightness < 220
    )

    return {
        "width": width,
        "height": height,
        "sharpness": round(sharpness, 1),
        "brightness": round(brightness, 1),
        "usable": usable,
    }


def analyze(data: bytes, grain_type: str = "Wheat") -> dict:
    if grain_type not in CROP_PREFIX:
        raise ValueError("Unsupported crop type.")

    try:
        with Image.open(io.BytesIO(data)) as original:
            image = ImageOps.exif_transpose(original).convert("RGB")
            image = image.resize(
                (224, 224),
                Image.Resampling.BILINEAR,
            )
    except Exception as exc:
        raise ValueError("Not a readable image.") from exc

    image_checks = _image_checks(data)
    scores = _read_probabilities(image)

    ranked = sorted(
        range(len(_labels)),
        key=lambda i: float(scores[i]),
        reverse=True,
    )

    best_index = ranked[0]
    best_label = _labels[best_index]
    predicted_crop = next(
        (
            crop
            for crop, prefix in CROP_PREFIX.items()
            if best_label.startswith(prefix)
        ),
        None,
    )

    crop_match = predicted_crop == grain_type

    top_predictions = [
        {
            "label": _labels[i],
            "crop": next(
                (
                    crop
                    for crop, prefix in CROP_PREFIX.items()
                    if _labels[i].startswith(prefix)
                ),
                None,
            ),
            "score": round(float(scores[i]) * 100, 2),
        }
        for i in ranked[:3]
    ]

    if crop_match:
        status = "screened"
        prediction = best_label
        confidence = round(float(scores[best_index]) * 100, 2)
        message = (
            "AI plant-leaf screening result. This is a model prediction, "
            "not a confirmed diagnosis. Independent validation is required."
        )
    else:
        status = "crop_mismatch"
        prediction = None
        confidence = None
        message = (
            f"The model's highest-scoring class belongs to {predicted_crop}, "
            f"not the selected crop ({grain_type}). No diagnosis was assigned."
        )

    if not image_checks["usable"]:
        message += (
            " Image quality checks raised a warning; consider uploading "
            "a clearer, well-lit image."
        )

    return {
        "mode": "trained",
        "status": status,
        "prediction": prediction,
        "predicted_crop": predicted_crop,
        "selected_crop": grain_type,
        "confidence": confidence,
        "top_predictions": top_predictions,
        "score_interpretation": (
            "Raw softmax score. It is not a calibrated probability or "
            "a measure of diagnostic certainty."
        ),
        "image_checks": image_checks,
        "message": message,
    }
