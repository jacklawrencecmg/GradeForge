"""Card authentication analysis - detect counterfeits and alterations."""
from __future__ import annotations

import numpy as np
import cv2


def analyze_authentication(front_img: np.ndarray, back_img: np.ndarray) -> dict:
    """Detect potential counterfeiting indicators and alterations.

    Returns dict with:
    - authenticity_score (0-100): Confidence card is authentic
    - issues: List of potential authenticity concerns
    - red_flags: Severity-weighted issues
    - recommendations: What to check in-hand
    """
    issues = []
    red_flags = []
    score = 100

    # 1. Print line consistency check (front/back should match)
    if front_img is not None and back_img is not None:
        print_consistency = _check_print_consistency(front_img, back_img)
        if print_consistency["concern"]:
            issues.append(print_consistency["message"])
            red_flags.append(("print_mismatch", print_consistency["severity"]))
            score -= print_consistency["severity_weight"]

    # 2. Color saturation anomalies (counterfeit cards often have off colors)
    if front_img is not None:
        color_analysis = _analyze_color_saturation(front_img)
        if color_analysis["anomaly"]:
            issues.append(color_analysis["message"])
            red_flags.append(("color_anomaly", color_analysis["severity"]))
            score -= color_analysis["severity_weight"]

    # 3. Cardstock thickness indicators (via edge analysis)
    if front_img is not None:
        stock_analysis = _check_cardstock_quality(front_img)
        if stock_analysis["concern"]:
            issues.append(stock_analysis["message"])
            red_flags.append(("cardstock_concern", stock_analysis["severity"]))
            score -= stock_analysis["severity_weight"]

    # 4. Foil pattern consistency (if foil card)
    if front_img is not None:
        foil_check = _check_foil_authenticity(front_img)
        if foil_check["concern"]:
            issues.append(foil_check["message"])
            red_flags.append(("foil_inconsistency", foil_check["severity"]))
            score -= foil_check["severity_weight"]

    # 5. Text alignment and printing quality
    if front_img is not None:
        text_check = _check_text_printing_quality(front_img)
        if text_check["concern"]:
            issues.append(text_check["message"])
            red_flags.append(("text_quality", text_check["severity"]))
            score -= text_check["severity_weight"]

    score = max(0, min(100, score))  # Clamp to 0-100

    recommendations = []
    if red_flags:
        for flag_type, severity in red_flags:
            if severity >= 8:
                recommendations.append({
                    "type": "critical",
                    "action": f"In-hand inspection required: {flag_type}",
                    "detail": f"Potential {flag_type} detected. Have an expert examine the physical card."
                })
            elif severity >= 5:
                recommendations.append({
                    "type": "warning",
                    "action": f"Check {flag_type} in person",
                    "detail": f"Slight {flag_type} detected. May or may not indicate counterfeit."
                })

    if score >= 90:
        authenticity_status = "likely_authentic"
    elif score >= 70:
        authenticity_status = "probably_authentic"
    elif score >= 50:
        authenticity_status = "authenticity_uncertain"
    else:
        authenticity_status = "authenticity_suspect"

    return {
        "authenticity_status": authenticity_status,
        "authenticity_score": int(score),
        "issues": issues,
        "red_flags": red_flags,
        "recommendations": recommendations,
    }


def _check_print_consistency(front: np.ndarray, back: np.ndarray) -> dict:
    """Check if print quality is consistent between front and back."""
    try:
        # Convert to grayscale and check print uniformity
        f_gray = cv2.cvtColor(front, cv2.COLOR_BGR2GRAY)
        b_gray = cv2.cvtColor(back, cv2.COLOR_BGR2GRAY)

        f_std = float(np.std(f_gray))
        b_std = float(np.std(b_gray))

        # Counterfeits often have one side much more uniform or different
        ratio = max(f_std, b_std) / (min(f_std, b_std) + 1)

        if ratio > 2.5:  # Significant imbalance
            return {
                "concern": True,
                "message": "Print quality differs significantly between front and back",
                "severity": "moderate",
                "severity_weight": 8
            }
    except Exception:
        pass

    return {"concern": False, "message": "", "severity": "none", "severity_weight": 0}


def _analyze_color_saturation(img: np.ndarray) -> dict:
    """Detect color saturation anomalies typical of counterfeits."""
    try:
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
        saturation = hsv[:, :, 1].astype(float) / 255.0

        mean_sat = np.mean(saturation)
        std_sat = np.std(saturation)

        # Counterfeits often have flat, over-saturated colors
        if mean_sat > 0.85 and std_sat < 0.1:
            return {
                "anomaly": True,
                "message": "Color saturation appears artificially uniform (possible reprint)",
                "severity": "moderate",
                "severity_weight": 7
            }
    except Exception:
        pass

    return {"anomaly": False, "message": "", "severity": "none", "severity_weight": 0}


def _check_cardstock_quality(img: np.ndarray) -> dict:
    """Assess cardstock quality indicators."""
    try:
        # Look for unnatural edge properties (counterfeit cards often have sharp/unnatural edges)
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        edges = cv2.Canny(gray, 100, 200)
        edge_count = np.sum(edges > 0)

        # Too many edges can indicate over-processing (counterfeit)
        if edge_count > gray.size * 0.15:
            return {
                "concern": True,
                "message": "Card edges show unusual edge characteristics",
                "severity": "minor",
                "severity_weight": 4
            }
    except Exception:
        pass

    return {"concern": False, "message": "", "severity": "none", "severity_weight": 0}


def _check_foil_authenticity(img: np.ndarray) -> dict:
    """Check foil pattern consistency (if present)."""
    try:
        # Detect highlight/reflection patterns typical of authentic foil
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

        # Look for the characteristic foil sparkle pattern
        # Counterfeit foil often has more uniform or artificial patterns
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        highlights = np.sum(gray > 240) / gray.size

        if highlights > 0.15:
            # Too many highlights - possible artificial foil
            return {
                "concern": True,
                "message": "Foil pattern shows unusual highlight distribution",
                "severity": "minor",
                "severity_weight": 3
            }
    except Exception:
        pass

    return {"concern": False, "message": "", "severity": "none", "severity_weight": 0}


def _check_text_printing_quality(img: np.ndarray) -> dict:
    """Check text clarity and registration (alignment)."""
    try:
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

        # Detect text edges
        laplacian = cv2.Laplacian(gray, cv2.CV_64F)
        text_sharpness = np.std(laplacian)

        # Poor text printing quality (fuzzy/misaligned) suggests counterfeit
        if text_sharpness < 10:
            return {
                "concern": True,
                "message": "Text printing shows blurriness or misalignment",
                "severity": "moderate",
                "severity_weight": 7
            }
    except Exception:
        pass

    return {"concern": False, "message": "", "severity": "none", "severity_weight": 0}
