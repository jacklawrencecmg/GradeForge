"""Batch analysis and trend reporting for multiple cards."""
from __future__ import annotations

from statistics import mean, stdev, median


def analyze_batch_trends(cards: list[dict]) -> dict:
    """Analyze trends across a batch of analyzed cards.

    Args:
        cards: List of card analysis results with 'assessment', 'gem', 'label'

    Returns:
        Trend data, statistics, and insights.
    """
    if not cards:
        return {"error": "No cards to analyze"}

    # Extract grades
    conservative_grades = []
    optimistic_grades = []
    psa10_statuses = []
    finding_counts = []
    has_findings = []

    for card in cards:
        assessment = card.get("assessment", {})
        cons = assessment.get("conservative_ceiling")
        opt = assessment.get("optimistic_ceiling")

        if cons is not None:
            conservative_grades.append(cons)
        if opt is not None:
            optimistic_grades.append(opt)

        psa10_status = assessment.get("psa10_eligibility", {}).get("status")
        if psa10_status:
            psa10_statuses.append(psa10_status)

        # Count findings
        total_findings = 0
        for side in ("front", "back"):
            findings = card.get(side, {}).get("findings", [])
            total_findings += sum(1 for f in findings if f.get("status") != "rejected")
        finding_counts.append(total_findings)
        has_findings.append(total_findings > 0)

    # Calculate statistics
    stats = {
        "total_cards": len(cards),
        "cards_with_findings": sum(has_findings),
        "cards_psa10_possible": sum(1 for s in psa10_statuses if s in ("credible_candidate", "not_ruled_out")),
        "cards_psa10_ruled_out": sum(1 for s in psa10_statuses if s == "ruled_out"),
    }

    grade_stats = {}
    if conservative_grades:
        grade_stats["conservative"] = {
            "min": min(conservative_grades),
            "max": max(conservative_grades),
            "mean": round(mean(conservative_grades), 1),
            "median": median(conservative_grades),
            "stdev": round(stdev(conservative_grades), 2) if len(conservative_grades) > 1 else 0
        }

    if optimistic_grades:
        grade_stats["optimistic"] = {
            "min": min(optimistic_grades),
            "max": max(optimistic_grades),
            "mean": round(mean(optimistic_grades), 1),
            "median": median(optimistic_grades),
            "stdev": round(stdev(optimistic_grades), 2) if len(optimistic_grades) > 1 else 0
        }

    # Finding patterns
    finding_stats = {
        "total_findings_across_batch": sum(finding_counts),
        "average_per_card": round(sum(finding_counts) / len(cards), 1),
        "max_findings_on_card": max(finding_counts) if finding_counts else 0,
        "distribution": _get_finding_distribution(finding_counts)
    }

    # Quality assessment
    quality = _assess_batch_quality(cards, stats, grade_stats)

    # Insights
    insights = _generate_insights(cards, stats, grade_stats, finding_stats)

    return {
        "statistics": stats,
        "grades": grade_stats,
        "findings": finding_stats,
        "quality_assessment": quality,
        "insights": insights,
        "recommendation": _get_batch_recommendation(stats, grade_stats, finding_stats)
    }


def _get_finding_distribution(counts: list[int]) -> dict:
    """Categorize cards by finding count."""
    if not counts:
        return {}

    dist = {
        "clean_no_findings": sum(1 for c in counts if c == 0),
        "minor_1_to_3_findings": sum(1 for c in counts if 1 <= c <= 3),
        "moderate_4_to_8_findings": sum(1 for c in counts if 4 <= c <= 8),
        "significant_9_plus_findings": sum(1 for c in counts if c > 8)
    }
    return dist


def _assess_batch_quality(cards: list[dict], stats: dict, grade_stats: dict) -> dict:
    """Assess overall quality of the batch."""
    total_cards = stats["total_cards"]
    psa10_possible = stats["cards_psa10_possible"]
    psa10_pct = round(100 * psa10_possible / total_cards, 1) if total_cards else 0

    if psa10_pct >= 50:
        quality_tier = "exceptional"
        quality_desc = "High proportion of near-mint cards (50%+ PSA 10 potential)"
    elif psa10_pct >= 30:
        quality_tier = "above_average"
        quality_desc = "Good quality batch with many premium cards (30-50% PSA 10 potential)"
    elif psa10_pct >= 10:
        quality_tier = "average"
        quality_desc = "Mixed quality batch (10-30% PSA 10 potential)"
    else:
        quality_tier = "below_average"
        quality_desc = "Batch skews toward lower grades (<10% PSA 10 potential)"

    return {
        "quality_tier": quality_tier,
        "description": quality_desc,
        "psa10_potential_percentage": psa10_pct,
        "avg_ceiling": grade_stats.get("optimistic", {}).get("mean")
    }


def _generate_insights(cards: list[dict], stats: dict, grade_stats: dict, finding_stats: dict) -> list[str]:
    """Generate actionable insights from batch data."""
    insights = []

    # Consistency insight
    if grade_stats.get("conservative", {}).get("stdev", 0) > 2:
        insights.append("Batch shows wide grade variance - mixed quality collection.")
    else:
        insights.append("Batch is consistent in quality - likely from same era/source.")

    # Finding prevalence
    if stats["cards_with_findings"] / stats["total_cards"] > 0.8:
        insights.append("Most cards show some defects - normal for vintage/played cards.")
    elif stats["cards_with_findings"] / stats["total_cards"] < 0.2:
        insights.append("Very few defects detected - batch appears exceptional.")

    # PSA 10 potential
    if stats["cards_psa10_possible"] > stats["total_cards"] * 0.3:
        insights.append("Strong PSA 10 potential in batch - consider professional grading.")
    elif stats["cards_psa10_ruled_out"] > stats["total_cards"] * 0.5:
        insights.append("Most cards ruled out for PSA 10 - focus on raw storage or lower grades.")

    # Finding density
    if finding_stats["average_per_card"] > 5:
        insights.append("High defect density per card - consider better imaging or more in-person inspection.")
    elif finding_stats["average_per_card"] < 1:
        insights.append("Low defect density - photos may have poor coverage. Consider additional images.")

    return insights


def _get_batch_recommendation(stats: dict, grade_stats: dict, finding_stats: dict) -> dict:
    """Recommend action on the batch."""
    if stats["cards_psa10_possible"] >= stats["total_cards"] * 0.3:
        return {
            "action": "Submit for professional grading",
            "reasoning": f"{stats['cards_psa10_possible']} cards ({round(100*stats['cards_psa10_possible']/stats['total_cards'])}%) have PSA 10 potential.",
            "priority": "high",
            "suggestion": "Start with highest-potential cards. Use Express service to maintain market interest."
        }

    elif grade_stats.get("optimistic", {}).get("mean", 0) >= 7:
        return {
            "action": "Selective professional grading",
            "reasoning": f"Average optimistic ceiling is {grade_stats.get('optimistic', {}).get('mean')}. Moderate grading ROI.",
            "priority": "medium",
            "suggestion": "Grade the strongest 20-30% of batch. Use Standard tier to manage costs."
        }

    else:
        return {
            "action": "Raw storage or bulk grading",
            "reasoning": f"Mostly lower-grade cards (avg {grade_stats.get('optimistic', {}).get('mean')}). Limited grading ROI.",
            "priority": "low",
            "suggestion": "Store raw for personal collection or bulk-grade for cost efficiency."
        }


def compare_card_to_batch(card: dict, batch_stats: dict) -> dict:
    """Compare a single card's grades to batch averages."""
    card_cons = card.get("assessment", {}).get("conservative_ceiling")
    card_opt = card.get("assessment", {}).get("optimistic_ceiling")
    batch_cons_mean = batch_stats.get("grades", {}).get("conservative", {}).get("mean")
    batch_opt_mean = batch_stats.get("grades", {}).get("optimistic", {}).get("mean")

    return {
        "card_conservative": card_cons,
        "batch_avg_conservative": batch_cons_mean,
        "conservative_vs_batch": f"+{card_cons - batch_cons_mean:.1f}" if card_cons and batch_cons_mean else "N/A",
        "card_optimistic": card_opt,
        "batch_avg_optimistic": batch_opt_mean,
        "optimistic_vs_batch": f"+{card_opt - batch_opt_mean:.1f}" if card_opt and batch_opt_mean else "N/A",
        "assessment": "Above batch average" if (card_opt or 0) > (batch_opt_mean or 0) else
                     "Below batch average" if (card_opt or 0) < (batch_opt_mean or 0) else
                     "At batch average"
    }
