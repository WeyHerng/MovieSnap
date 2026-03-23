from __future__ import annotations

import re
from typing import List, Tuple, Dict, Any

import cv2
import numpy as np
import easyocr

# IMPORTANT: create Reader once (loading model is expensive)
READER = easyocr.Reader(["en"], gpu=False)

COMMON_UI_PHRASES = [
    "top 10", "top ten", "trending", "continue watching", "new episodes",
    "because you watched", "my list", "popular", "recommended", "today",
    "netflix", "prime", "amazon", "disney", "hotstar", "tv shows", "movies"
]


def preprocess_for_ocr(img_bgr: np.ndarray) -> np.ndarray:
    """
    Make UI screenshot text easier to read by OCR:
    grayscale -> boost contrast -> blur -> adaptive threshold
    """
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    gray = cv2.convertScaleAbs(gray, alpha=1.4, beta=0)
    gray = cv2.GaussianBlur(gray, (3, 3), 0)
    thr = cv2.adaptiveThreshold(
        gray, 255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        31, 7
    )
    return thr


def normalize_text(s: str) -> str:
    s = s.strip()
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"[•·|]+$", "", s).strip()
    return s


def looks_like_title(s: str) -> bool:
    """
    Simple heuristics to filter out obvious UI labels.
    (We’ll improve this later.)
    """
    if len(s) < 2 or len(s) > 45:
        return False

    lower = s.lower()
    for phrase in COMMON_UI_PHRASES:
        if phrase in lower:
            return False

    # Must contain letters
    if sum(c.isalpha() for c in s) == 0:
        return False

    # Too many odd characters -> likely junk
    weird = sum(not (c.isalnum() or c.isspace() or c in ":&'-.") for c in s)
    if weird >= 3:
        return False

    return True


def dedupe_keep_order(items: List[str]) -> List[str]:
    seen = set()
    out = []
    for x in items:
        k = x.lower()
        if k not in seen:
            seen.add(k)
            out.append(x)
    return out


def extract_text_and_titles(image_path: str, conf_threshold: float = 0.45) -> Tuple[List[str], List[Dict[str, Any]]]:
    """
    Returns:
      titles: filtered list of likely movie/show titles
      raw_ocr: list of all OCR detections with confidence for debugging
    """
    img_bgr = cv2.imread(image_path)
    if img_bgr is None:
        raise ValueError("Could not read image from disk.")

    proc = preprocess_for_ocr(img_bgr)
    results = READER.readtext(proc)  # (bbox, text, conf)

    raw_ocr: List[Dict[str, Any]] = []
    candidates: List[str] = []

    for bbox, text, conf in results:
        text_n = normalize_text(text)
        raw_ocr.append({"text": text_n, "conf": float(conf)})

        if conf < conf_threshold:
            continue
        if looks_like_title(text_n):
            candidates.append(text_n)

    titles = dedupe_keep_order(candidates)
    return titles, raw_ocr