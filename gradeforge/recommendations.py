"""Storage and grading service recommendations."""
from __future__ import annotations


def get_storage_recommendations(assessment: dict, card_condition: dict) -> dict:
    """Recommend PSA vs. raw storage based on grade ceiling and condition.

    Returns:
    - storage_format: "PSA", "raw", or "either"
    - reason: Explanation for recommendation
    - grading_timing: When to submit for grading
    - estimated_value_impact: Rough PSA vs. raw value difference
    """
    conservative = assessment.get("conservative_ceiling")
    optimistic = assessment.get("optimistic_ceiling")
    psa10_status = assessment.get("psa10_eligibility", {}).get("status")
    num_findings = sum(1 for s in ("front", "back")
                      for finding in card_condition.get(s, {}).get("findings", [])
                      if finding.get("status") != "rejected")

    # Decision logic
    if optimistic is None or conservative is None:
        return {
            "storage_format": "either",
            "reason": "Insufficient evidence to determine best storage. Both PSA and raw are viable.",
            "grading_timing": "Collect more/better photos first",
            "estimated_value_impact": "Unknown"
        }

    if optimistic >= 9 and psa10_status in ("not_ruled_out", "credible_candidate"):
        return {
            "storage_format": "PSA",
            "reason": f"High PSA 9-10 potential ({conservative}-{optimistic} ceiling). PSA encasement significantly increases collectibility and value.",
            "grading_timing": "Submit now - card is in optimal condition. Quality will only decline with time.",
            "estimated_value_impact": f"PSA grade 9-10 cards trade at 3-8x raw card value",
            "value_estimate_note": "Varies by card rarity and market demand"
        }

    if optimistic >= 7 and conservative >= 6:
        return {
            "storage_format": "PSA",
            "reason": f"Solid grading potential ({conservative}-{optimistic}). PSA 7-8 grades provide authentication and modest premium over raw.",
            "grading_timing": "Submit within 3-6 months. Card is stable; timing is flexible.",
            "estimated_value_impact": f"PSA grade 7-8 cards trade at 1.5-3x raw card value",
            "value_estimate_note": "Increases with player/character popularity"
        }

    if conservative <= 5 or num_findings > 8:
        return {
            "storage_format": "raw",
            "reason": f"Low grading ceiling ({conservative}-{optimistic}) or multiple significant issues. Raw storage is more cost-effective.",
            "grading_timing": "Skip professional grading for now. Store raw in protective sleeve.",
            "estimated_value_impact": "PSA cost (~$10-20) often exceeds grade premium for lower grades",
            "value_estimate_note": "Only submit if card has sentimental/personal value"
        }

    return {
        "storage_format": "either",
        "reason": f"Moderate grading potential ({conservative}-{optimistic}). Either storage format is reasonable; decision depends on personal preference.",
        "grading_timing": "Submit if you value authentication; otherwise store raw.",
        "estimated_value_impact": "PSA grade 6-7 cards trade at 1-2x raw value",
        "value_estimate_note": "Market dependent"
    }


def get_grading_service_recommendations(assessment: dict, card_info: dict) -> dict:
    """Recommend which grading service and service level.

    Returns list of service options with details.
    """
    conservative = assessment.get("conservative_ceiling")
    psa10_status = assessment.get("psa10_eligibility", {}).get("status")

    recommendations = []

    # PSA is the standard
    if conservative and conservative >= 8:
        recommendations.append({
            "service": "PSA",
            "tier": "Express (20-day)",
            "rationale": f"High-grade card ({conservative}+). Express turnaround maintains market interest.",
            "cost_estimate": "$20-30 per card",
            "pros": ["Highest market recognition", "Fastest turnaround", "Best authentication"],
            "cons": ["Higher cost", "Smaller encasement"]
        })
    elif conservative and conservative >= 6:
        recommendations.append({
            "service": "PSA",
            "tier": "Standard (40-day)",
            "rationale": f"Mid-grade card ({conservative}). Standard tier is cost-effective.",
            "cost_estimate": "$10-15 per card",
            "pros": ["Market standard", "Established authentication", "Reasonable cost"],
            "cons": ["Longer wait", "May see price movement during wait"]
        })
    else:
        recommendations.append({
            "service": "PSA",
            "tier": "Bulk (60+ day)",
            "rationale": "Lower-grade card. Bulk service minimizes cost.",
            "cost_estimate": "$5-8 per card",
            "pros": ["Minimal cost", "Still PSA standard", "Fine for casual collectors"],
            "cons": ["Longest turnaround", "Market lag risk"]
        })

    # Beckett as secondary option
    recommendations.append({
        "service": "Beckett",
        "tier": "Standard",
        "rationale": "Second-most recognized grader. Similar to PSA tier structure.",
        "cost_estimate": "$15-25 per card",
        "pros": ["Good market recognition", "Tight slabs", "Distinct brand"],
        "cons": ["Slightly less popular than PSA", "Longer processing"]
    })

    # SGC for vintage cards
    if card_info.get("estimated_year", 2024) < 1990:
        recommendations.append({
            "service": "SGC",
            "tier": "Standard",
            "rationale": "Vintage card. SGC specializes in pre-1980s cards and commands premium for vintage.",
            "cost_estimate": "$20-40 per card",
            "pros": ["Vintage specialty", "Premium recognition for old cards", "Iconic holder"],
            "cons": ["Higher cost", "Longer turnaround", "Less liquid than PSA"]
        })

    return {
        "recommendations": recommendations,
        "decision_note": "PSA is standard for modern cards. Choose tier based on budget and urgency.",
        "timing_note": "Submit when confident in condition; delays may expose card to wear."
    }


def get_ceiling_explanation(assessment: dict, findings_by_side: dict) -> dict:
    """Provide detailed explanation of why ceiling is what it is.

    Returns detailed breakdown of contributing factors.
    """
    conservative = assessment.get("conservative_ceiling")
    optimistic = assessment.get("optimistic_ceiling")
    psa10_status = assessment.get("psa10_eligibility", {}).get("status")
    psa10_detail = assessment.get("psa10_eligibility", {}).get("detail", "")
    grade_limiting = assessment.get("grade_limiting", [])

    limiting_factors = []

    # Parse centering (PSA published limits)
    for item in assessment.get("checklist", []):
        if "centering" in item["id"] and item["status"] != "pass_observed":
            limiting_factors.append({
                "category": "Centering",
                "issue": item["observed"],
                "impact": f"Caps grade at {item.get('detail', 'lower grade')}",
                "severity": "critical" if item["status"] == "fail_observed" else "moderate"
            })

    # Parse defect findings
    for limiting in grade_limiting:
        limiting_factors.append({
            "category": limiting.get("requirement", "Defect"),
            "issue": limiting.get("detail", "Finding detected"),
            "impact": f"Conservative: {limiting['conservative_cap']}, Optimistic: {limiting['optimistic_cap']}",
            "severity": "critical" if limiting["conservative_cap"] <= 6 else "moderate"
        })

    # Count unassessed items
    unassessed = [c for c in assessment.get("checklist", [])
                 if c["status"] == "unknown_not_assessed"]
    if unassessed:
        limiting_factors.append({
            "category": "Photo Coverage",
            "issue": f"{len(unassessed)} items not assessed from photos",
            "impact": f"Conservative capped at 9 (needs all items verified for PSA 10)",
            "severity": "moderate"
        })

    return {
        "conservative_ceiling": conservative,
        "optimistic_ceiling": optimistic,
        "psa10_verdict": psa10_status,
        "psa10_reason": psa10_detail,
        "limiting_factors": limiting_factors,
        "summary": f"Grade range: PSA {conservative}-{optimistic}. "
                  f"{'PSA 10 is possible but unlikely.' if psa10_status == 'unlikely' else 'PSA 10 is ruled out.' if psa10_status == 'ruled_out' else 'PSA 10 is a reasonable possibility from photos alone.'}",
        "improvement_opportunities": _get_improvement_tips(findings_by_side, limiting_factors)
    }


def _get_improvement_tips(findings_by_side: dict, limiting_factors: list) -> list:
    """Suggest how to improve grade or confirm ceiling."""
    tips = []

    # If centering is limiting factor
    centering_limited = any("Centering" in str(factor.get("category", "")) for factor in limiting_factors)
    if centering_limited:
        tips.append({
            "type": "photography",
            "action": "Confirm centering with square angle photo",
            "detail": "Measure left/right and top/bottom spacing to verify centering math."
        })

    # If defects are limiting
    if len(limiting_factors) > 2:
        tips.append({
            "type": "photography",
            "action": "Provide macro/detail photos of identified defects",
            "detail": "Close-ups help confirm severity and may reclassify some as 'not damage'."
        })

    # If unassessed items
    if any("not assessed" in str(factor.get("issue", "")) for factor in limiting_factors):
        tips.append({
            "type": "photography",
            "action": "Photograph areas not assessed (back, corners, stain, print lines)",
            "detail": "Current photos may have poor coverage of some regions. Additional photos can unlock ceiling."
        })

    if not tips:
        tips.append({
            "type": "confirmation",
            "action": "Current ceiling is robust",
            "detail": "Photos provide good evidence. In-person inspection by grader will likely confirm this range."
        })

    return tips
