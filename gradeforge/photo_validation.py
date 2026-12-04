"""Photo Validation Engine - Real-time feedback on upload quality.

Validates photos immediately upon upload and provides:
- Acceptance/rejection status
- Quality score (0-100)
- Specific issues found
- Actionable guidance for improvement
"""
from __future__ import annotations

import cv2
import numpy as np
from typing import NamedTuple


class PhotoValidation(NamedTuple):
    """Photo validation result with detailed feedback."""
    is_acceptable: bool  # True if photo is good for analysis
    quality_score: float  # 0-100
    issues: list[str]  # What's wrong
    warnings: list[str]  # Non-critical issues
    recommendations: list[str]  # How to fix it
    details: dict  # Detailed metrics


def validate_photo(image_data: bytes) -> PhotoValidation:
    """
    Validate uploaded photo for card analysis.

    Checks:
    - Image is readable and not corrupted
    - Card is visible and fills frame (25-90% of image)
    - Lighting is adequate (not too dark/bright)
    - Focus/sharpness is good
    - No extreme blur or motion
    - Aspect ratio is reasonable
    - Resolution is sufficient (min 1080p recommended)

    Returns:
        PhotoValidation with acceptance status and feedback
    """

    # Try to read image
    try:
        nparr = np.frombuffer(image_data, np.uint8)
        image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

        if image is None:
            return PhotoValidation(
                is_acceptable=False,
                quality_score=0,
                issues=["Image file is corrupted or unreadable"],
                warnings=[],
                recommendations=["Upload a valid JPEG or PNG photo"],
                details={}
            )
    except Exception as e:
        return PhotoValidation(
            is_acceptable=False,
            quality_score=0,
            issues=[f"Could not read image: {str(e)}"],
            warnings=[],
            recommendations=["Check file format and try again"],
            details={}
        )

    # Analyze image
    h, w = image.shape[:2]
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    issues = []
    warnings = []
    recommendations = []
    scores = []

    # 1. Resolution check
    resolution_score = _check_resolution(h, w, issues, recommendations)
    scores.append(resolution_score)

    # 2. Card visibility check
    visibility_score = _check_card_visibility(image, gray, issues, recommendations)
    scores.append(visibility_score)

    # 3. Lighting check
    lighting_score = _check_lighting(gray, issues, recommendations)
    scores.append(lighting_score)

    # 4. Focus/sharpness check
    sharpness_score = _check_sharpness(gray, issues, recommendations)
    scores.append(sharpness_score)

    # 5. Blur check
    blur_score = _check_blur(gray, issues, recommendations)
    scores.append(blur_score)

    # 6. Aspect ratio check
    aspect_score = _check_aspect_ratio(w, h, warnings, recommendations)
    scores.append(aspect_score)

    # 7. Glare/reflection check
    glare_score = _check_glare(image, warnings, recommendations)
    scores.append(glare_score)

    # 8. Rotation check
    rotation_score = _check_rotation(image, warnings, recommendations)
    scores.append(rotation_score)

    # Calculate overall quality score
    quality_score = float(np.mean(scores))

    # Determine acceptability
    is_acceptable = quality_score >= 70 and len(issues) == 0

    details = {
        "resolution": f"{w}x{h}",
        "aspect_ratio": f"{w/h:.2f}",
        "brightness": int(gray.mean()),
        "contrast": int(gray.std()),
        "sharpness_score": sharpness_score,
        "blur_score": blur_score,
        "component_scores": {
            "resolution": resolution_score,
            "visibility": visibility_score,
            "lighting": lighting_score,
            "sharpness": sharpness_score,
            "blur": blur_score,
            "aspect_ratio": aspect_score,
            "glare": glare_score,
            "rotation": rotation_score
        }
    }

    return PhotoValidation(
        is_acceptable=is_acceptable,
        quality_score=quality_score,
        issues=issues,
        warnings=warnings,
        recommendations=recommendations,
        details=details
    )


def _check_resolution(h: int, w: int, issues: list, recommendations: list) -> float:
    """Check if resolution is adequate."""
    min_res = 1080  # Minimum dimension

    if min(h, w) < 480:
        issues.append("Image is too small (resolution too low)")
        recommendations.append("Take photo with a higher resolution camera or phone")
        return 10
    elif min(h, w) < 1080:
        recommendations.append("Higher resolution would improve analysis accuracy")
        return 60
    elif min(h, w) >= 2160:
        return 100
    else:
        return 85


def _check_card_visibility(image: np.ndarray, gray: np.ndarray, issues: list, recommendations: list) -> float:
    """Check if card is clearly visible and fills frame appropriately."""
    h, w = image.shape[:2]

    # Detect edges (card edges are usually high contrast)
    edges = cv2.Canny(gray, 50, 150)

    # Count edge pixels
    edge_ratio = cv2.countNonZero(edges) / (h * w)

    # Card should have moderate edge content (not too little, not too much)
    if edge_ratio < 0.01:
        issues.append("Card is not clearly visible or edges cannot be detected")
        recommendations.append("Make sure the entire card is in frame with clear edges visible")
        return 20
    elif edge_ratio > 0.3:
        issues.append("Image has too much clutter or multiple objects")
        recommendations.append("Isolate the card - remove background clutter and other objects")
        return 30

    # Check if card fills adequate portion of frame
    # Find contours to estimate card area
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    if not contours:
        issues.append("Cannot detect card outline")
        recommendations.append("Ensure card edges are sharp and well-defined")
        return 25

    # Get largest contour (should be the card)
    largest = max(contours, key=cv2.contourArea)
    card_area = cv2.contourArea(largest)
    image_area = h * w
    card_ratio = card_area / image_area

    if card_ratio < 0.15:
        issues.append("Card is too small in frame")
        recommendations.append("Move closer or zoom in so card fills 25-80% of frame")
        return 35
    elif card_ratio > 0.95:
        issues.append("Card fills almost entire frame - too close")
        recommendations.append("Step back slightly so edges of card are visible")
        return 45
    elif card_ratio < 0.25:
        recommendations.append("Card fills less than 25% of frame - consider moving closer")
        return 70
    else:
        return 95


def _check_lighting(gray: np.ndarray, issues: list, recommendations: list) -> float:
    """Check if lighting is adequate."""
    brightness = gray.mean()

    if brightness < 50:
        issues.append("Image is too dark")
        recommendations.append("Increase lighting - use natural light or add lamp")
        return 15
    elif brightness < 80:
        recommendations.append("Image is somewhat dark - more light would help")
        return 60
    elif brightness > 230:
        issues.append("Image is overexposed/too bright")
        recommendations.append("Reduce lighting or avoid pointing at bright light source")
        return 25
    elif brightness > 200:
        recommendations.append("Image is quite bright - slight reduction in light might help")
        return 70
    else:
        return 95


def _check_sharpness(gray: np.ndarray, issues: list, recommendations: list) -> float:
    """Check if image is in focus."""
    # Laplacian variance for sharpness
    laplacian = cv2.Laplacian(gray, cv2.CV_64F)
    sharpness = laplacian.var()

    if sharpness < 50:
        issues.append("Image is out of focus (blurry)")
        recommendations.append("Tap to focus on card, or move camera closer/farther until sharp")
        return 20
    elif sharpness < 150:
        recommendations.append("Image is slightly out of focus - tap to focus for better clarity")
        return 65
    elif sharpness > 500:
        return 100
    else:
        return 85


def _check_blur(gray: np.ndarray, issues: list, recommendations: list) -> float:
    """Detect motion blur."""
    # FFT-based blur detection
    f_transform = np.fft.fft2(gray)
    f_shift = np.fft.fftshift(f_transform)
    magnitude = np.abs(f_shift)

    # Sum of central region vs edges
    h, w = gray.shape
    center_region = magnitude[h//4:3*h//4, w//4:3*w//4].sum()
    total = magnitude.sum()

    center_ratio = center_region / (total + 1e-6)

    if center_ratio < 0.3:
        issues.append("Image appears to have motion blur")
        recommendations.append("Hold camera steady or increase light for faster shutter speed")
        return 30
    elif center_ratio < 0.5:
        recommendations.append("Image shows some motion - try to hold very steady")
        return 65
    else:
        return 95


def _check_aspect_ratio(w: int, h: int, warnings: list, recommendations: list) -> float:
    """Check if aspect ratio is reasonable."""
    aspect = w / h

    # Card is rectangular, so aspect should be reasonable
    if aspect < 0.5 or aspect > 2.0:
        warnings.append("Image has unusual aspect ratio")
        recommendations.append("Try a more standard portrait or landscape orientation")
        return 70
    else:
        return 95


def _check_glare(image: np.ndarray, warnings: list, recommendations: list) -> float:
    """Detect glare/reflections on card."""
    # Look for bright spots
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    very_bright = (gray > 240).sum()

    if very_bright > image.size * 0.05:
        warnings.append("Image has glare or bright reflections")
        recommendations.append("Adjust lighting angle to eliminate glossy reflections")
        return 70
    else:
        return 95


def _check_rotation(image: np.ndarray, warnings: list, recommendations: list) -> float:
    """Check if card appears straight/properly oriented."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 50, 150)

    # Detect lines
    lines = cv2.HoughLinesP(edges, 1, np.pi/180, 50, minLineLength=50, maxLineGap=10)

    if lines is None or len(lines) < 2:
        return 85  # Can't assess, assume ok

    # Check if any lines are significantly rotated
    angles = []
    for line in lines:
        x1, y1, x2, y2 = line[0]
        angle = np.arctan2(y2 - y1, x2 - x1) * 180 / np.pi
        angles.append(abs(angle))

    # Card edges should be mostly horizontal/vertical
    straight_lines = sum(1 for a in angles if a < 10 or a > 80)

    if len(angles) > 0:
        ratio = straight_lines / len(angles)
        if ratio < 0.3:
            warnings.append("Card appears rotated")
            recommendations.append("Straighten card to be horizontal or vertical")
            return 65

    return 90
