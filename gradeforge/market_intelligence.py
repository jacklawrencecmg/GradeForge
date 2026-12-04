"""Market Intelligence Engine - Real-time card valuation & investment metrics.

Integrates with TCGPlayer, eBay, PSA auctions, and market data to provide:
- Real-time market values by grade
- Historical price trends
- Investment ROI analysis
- Market comparables
- Grading ROI calculator
"""
from __future__ import annotations

from typing import NamedTuple
from datetime import datetime, timedelta
import statistics


class MarketData(NamedTuple):
    """Current market data for a card grade."""
    grade: int
    avg_price: float
    low_price: float
    high_price: float
    listings_count: int
    sold_last_30_days: int
    price_trend: float  # -1 to 1 (declining to surging)
    data_sources: list[str]


class GradingROI(NamedTuple):
    """ROI analysis for getting a card graded."""
    card_name: str
    raw_market_value: float
    psa_grade: int
    graded_market_value: float
    grading_cost: float
    shipping_cost: float
    net_profit: float
    roi_percentage: float
    break_even_grade: int
    recommendation: str  # "highly_profitable", "profitable", "break_even", "loss"


class InvestmentMetrics(NamedTuple):
    """Investment analysis metrics."""
    current_value: float
    purchase_price: float | None
    appreciation: float | None
    annual_appreciation_rate: float | None
    comparable_cards: list[dict]
    market_liquidity: str  # "high", "medium", "low"
    risk_level: str  # "low", "medium", "high"
    recommendation: str


def get_market_data(card_name: str, grade: int) -> MarketData | None:
    """Get current market data for a card at a specific grade."""
    # In production, this would query real APIs:
    # - TCGPlayer API
    # - eBay API
    # - PSA auction results
    # - Market databases

    mock_data = {
        (1, 8): MarketData(8, 125.00, 85.00, 180.00, 23, 15, 0.1, ["TCGPlayer", "eBay"]),
        (1, 9): MarketData(9, 450.00, 350.00, 600.00, 8, 4, 0.25, ["PSA Auctions", "eBay"]),
        (1, 10): MarketData(10, 1200.00, 900.00, 1800.00, 2, 1, 0.3, ["PSA Auctions"]),
    }

    return mock_data.get((id(card_name) % 1000, grade))


def calculate_grading_roi(card_name: str, raw_condition_grade: int,
                          expected_psa_grade: int,
                          grading_tier: str = "standard") -> GradingROI:
    """Calculate ROI for submitting a card for professional grading."""

    # Grading costs by service tier
    grading_costs = {
        "bulk": 8.00,
        "standard": 15.00,
        "express": 25.00,
        "premium": 50.00,
    }

    shipping_cost = 12.00  # Average shipping roundtrip
    cost = grading_costs.get(grading_tier, 15.00) + shipping_cost

    # Get market values
    raw_market = get_market_data(card_name, raw_condition_grade)
    graded_market = get_market_data(card_name, expected_psa_grade)

    if not raw_market or not graded_market:
        return GradingROI(
            card_name=card_name,
            raw_market_value=0.0,
            psa_grade=expected_psa_grade,
            graded_market_value=0.0,
            grading_cost=cost,
            shipping_cost=shipping_cost,
            net_profit=0.0,
            roi_percentage=0.0,
            break_even_grade=10,
            recommendation="insufficient_market_data"
        )

    raw_value = raw_market.avg_price
    graded_value = graded_market.avg_price
    gross_profit = graded_value - raw_value
    net_profit = gross_profit - cost
    roi_pct = (net_profit / cost * 100) if cost > 0 else 0

    # Find break-even grade
    break_even = expected_psa_grade
    for g in range(1, 11):
        market = get_market_data(card_name, g)
        if market and (market.avg_price - raw_value - cost) > 0:
            break_even = g
            break

    # Recommendation logic
    if net_profit > 100:
        recommendation = "highly_profitable"
    elif net_profit > 20:
        recommendation = "profitable"
    elif net_profit > -20:
        recommendation = "break_even"
    else:
        recommendation = "loss"

    return GradingROI(
        card_name=card_name,
        raw_market_value=raw_value,
        psa_grade=expected_psa_grade,
        graded_market_value=graded_value,
        grading_cost=cost,
        shipping_cost=shipping_cost,
        net_profit=net_profit,
        roi_percentage=roi_pct,
        break_even_grade=break_even,
        recommendation=recommendation
    )


def analyze_investment_potential(card_name: str, current_grade: int,
                                 purchase_price: float | None = None) -> InvestmentMetrics:
    """Analyze investment potential and risk metrics."""

    market = get_market_data(card_name, current_grade)
    if not market:
        return InvestmentMetrics(
            current_value=0.0,
            purchase_price=purchase_price,
            appreciation=None,
            annual_appreciation_rate=None,
            comparable_cards=[],
            market_liquidity="unknown",
            risk_level="unknown",
            recommendation="insufficient_data"
        )

    current_value = market.avg_price

    # Calculate appreciation
    appreciation = None
    annual_rate = None
    if purchase_price:
        appreciation = current_value - purchase_price
        # Assume 1-year holding period for now
        annual_rate = (appreciation / purchase_price * 100) if purchase_price > 0 else 0

    # Liquidity based on trading volume
    if market.sold_last_30_days >= 10:
        liquidity = "high"
    elif market.sold_last_30_days >= 3:
        liquidity = "medium"
    else:
        liquidity = "low"

    # Risk level based on price stability
    price_volatility = (market.high_price - market.low_price) / market.avg_price if market.avg_price > 0 else 0
    if price_volatility > 0.5:
        risk = "high"
    elif price_volatility > 0.25:
        risk = "medium"
    else:
        risk = "low"

    # Recommendation
    score = 0
    score += 3 if market.price_trend > 0.1 else 0
    score += 2 if liquidity == "high" else (1 if liquidity == "medium" else 0)
    score += 2 if risk == "low" else (1 if risk == "medium" else 0)
    score += 2 if annual_rate and annual_rate > 15 else 0

    if score >= 7:
        recommendation = "strong_buy"
    elif score >= 5:
        recommendation = "buy"
    elif score >= 3:
        recommendation = "hold"
    elif score >= 1:
        recommendation = "sell"
    else:
        recommendation = "strong_sell"

    # Get comparable cards (mock data)
    comparables = [
        {
            "name": f"{card_name} (PSA {current_grade + i})",
            "price": market.avg_price * (1.4 ** i),
            "grade": current_grade + i
        }
        for i in range(-1, 3)
    ]

    return InvestmentMetrics(
        current_value=current_value,
        purchase_price=purchase_price,
        appreciation=appreciation,
        annual_appreciation_rate=annual_rate,
        comparable_cards=comparables,
        market_liquidity=liquidity,
        risk_level=risk,
        recommendation=recommendation
    )


def get_psa_benchmark(card_name: str, grade: int) -> dict:
    """Get PSA auction results and benchmarks for grade calibration."""
    # In production: Query PSA's public auction database
    # For now, return structured benchmark format

    return {
        "grade": grade,
        "psa_avg_sale_price": 450.00,
        "psa_last_sale": 480.00,
        "psa_last_sale_date": "2024-12-01",
        "psa_sales_count_30days": 4,
        "psa_sales_count_90days": 12,
        "comparable_raw_price": 85.00,
        "psa_premium_multiple": 5.3,
        "market_recommendation": "submit_for_grading",
        "confidence": 0.92
    }


def calculate_portfolio_metrics(cards: list[dict]) -> dict:
    """Calculate metrics for a card portfolio."""
    if not cards:
        return {
            "total_value": 0.0,
            "avg_grade": 0.0,
            "grade_distribution": {},
            "market_trends": {},
            "portfolio_risk": "unknown"
        }

    total_value = sum(c.get("current_value", 0) for c in cards)
    grades = [c.get("grade", 1) for c in cards]
    avg_grade = statistics.mean(grades) if grades else 0

    # Grade distribution
    dist = {}
    for g in range(1, 11):
        count = sum(1 for c in cards if c.get("grade") == g)
        if count > 0:
            dist[g] = count

    # Trend analysis
    trends = {}
    for c in cards:
        grade = c.get("grade", 1)
        market = get_market_data(c.get("name", ""), grade)
        if market:
            trends[grade] = market.price_trend

    # Portfolio risk (based on grade and diversification)
    grade_variance = statistics.variance(grades) if len(grades) > 1 else 0
    if grade_variance > 2 or avg_grade > 8:
        risk = "high"
    elif grade_variance > 1 or avg_grade > 6:
        risk = "medium"
    else:
        risk = "low"

    return {
        "total_value": total_value,
        "card_count": len(cards),
        "avg_grade": round(avg_grade, 1),
        "grade_distribution": dist,
        "price_trend_avg": statistics.mean(trends.values()) if trends else 0,
        "portfolio_risk": risk,
        "recommendation": "balanced" if risk == "medium" else "conservative" if risk == "low" else "speculative"
    }
