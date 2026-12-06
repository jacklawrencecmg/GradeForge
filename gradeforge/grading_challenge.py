"""Grading Challenge Game System - Interactive Learning Platform"""
from datetime import datetime, timedelta
from typing import Optional
import json
import uuid

class GradingChallenge:
    """Interactive grading challenge questions and scoring system."""

    # Comprehensive question database with real grading scenarios
    QUESTIONS = [
        {
            "id": "centering-1",
            "difficulty": "beginner",
            "category": "Centering",
            "question": "What centering ratio do you observe on this card?",
            "image_description": "Card with visible left-to-right centering",
            "options": [
                {"text": "60/40 - Near Perfect", "value": "60-40", "correct": True},
                {"text": "70/30 - Off-Center", "value": "70-30", "correct": False},
                {"text": "50/50 - Perfectly Centered", "value": "50-50", "correct": False},
                {"text": "55/45 - Slightly Off", "value": "55-45", "correct": False}
            ],
            "explanation": "This card shows excellent 60/40 centering, which is within PSA's near-perfect standard. The white border on the left is roughly 60% of the border on the right.",
            "points": 10,
            "tips": [
                "60/40 means the border on one side is 20% larger than the other",
                "Measure horizontal white borders on both sides",
                "PSA accepts 60/40 or better for PSA 10"
            ]
        },
        {
            "id": "centering-2",
            "difficulty": "intermediate",
            "category": "Centering",
            "question": "Evaluate both horizontal AND vertical centering on this card. Which statement is most accurate?",
            "image_description": "Card with imperfect centering on both axes",
            "options": [
                {"text": "Horizontal 65/35, Vertical 60/40 - Below PSA 10 threshold", "value": "h65v60", "correct": True},
                {"text": "Horizontal 60/40, Vertical 60/40 - Perfect PSA 10", "value": "h60v60", "correct": False},
                {"text": "Horizontal 70/30, Vertical 55/45 - PSA 9", "value": "h70v55", "correct": False},
                {"text": "Perfectly centered 50/50 on both axes", "value": "50-50", "correct": False}
            ],
            "explanation": "This card shows horizontal centering of 65/35 (too far off for PSA 10) and vertical centering of 60/40 (acceptable). The horizontal centering fails the threshold, dropping this card below PSA 10 regardless of other factors.",
            "points": 15,
            "tips": [
                "PSA 10 requires BOTH horizontal AND vertical centering of 60/40 or better",
                "If either axis fails, the card cannot achieve PSA 10",
                "Even one centering axis at 65/35 or worse disqualifies PSA 10"
            ]
        },
        {
            "id": "surface-1",
            "difficulty": "beginner",
            "category": "Surface",
            "question": "What surface condition do you observe?",
            "image_description": "Card with pristine print and no visible wear",
            "options": [
                {"text": "Pristine - No visible wear or defects", "value": "pristine", "correct": True},
                {"text": "Minor print spotting", "value": "minor-spots", "correct": False},
                {"text": "Significant print spots and scratches", "value": "significant", "correct": False},
                {"text": "Heavy print defects and wear", "value": "heavy", "correct": False}
            ],
            "explanation": "The surface is pristine with no visible print spots, scratches, or manufacturing defects. This is ideal for a high-grade card.",
            "points": 10,
            "tips": [
                "Look for any dots, marks, or discoloration on the card surface",
                "Print spots are small dots caused by printing process imperfections",
                "Even minor print spots can lower a card's grade",
                "Surface is one of the four critical components of PSA grading"
            ]
        },
        {
            "id": "corners-1",
            "difficulty": "beginner",
            "category": "Corners",
            "question": "What corner condition do you assess?",
            "image_description": "Card with sharp, well-defined corners",
            "options": [
                {"text": "Sharp and perfect - ideal condition", "value": "sharp", "correct": True},
                {"text": "Slight rounding from handling", "value": "slight-round", "correct": False},
                {"text": "Heavy rounding and wear", "value": "heavy-round", "correct": False},
                {"text": "Creased or damaged corners", "value": "creased", "correct": False}
            ],
            "explanation": "The corners show sharp, well-defined edges with no rounding or wear. This is essential for achieving PSA 10. Card corners are extremely vulnerable and even minor rounding can impact the grade.",
            "points": 10,
            "tips": [
                "Sharp corners are critical for high grades",
                "Look at all four corners of the card",
                "Even slight rounding can be visible on close inspection",
                "Compare corner sharpness to known reference images"
            ]
        },
        {
            "id": "edges-1",
            "difficulty": "beginner",
            "category": "Edges",
            "question": "What edge condition do you observe?",
            "image_description": "Card with clean, unblemished edges",
            "options": [
                {"text": "Clean edges with no wear or spotting", "value": "clean", "correct": True},
                {"text": "Minor edge spotting visible", "value": "minor-spots", "correct": False},
                {"text": "Significant edge wear and spotting", "value": "significant", "correct": False},
                {"text": "Heavy edge damage and discoloration", "value": "heavy", "correct": False}
            ],
            "explanation": "The edges are clean and unblemished with no visible spotting or wear. Edge condition significantly impacts the final grade. This card shows excellent edge quality.",
            "points": 10,
            "tips": [
                "Examine edges from both front and back views",
                "Edge spotting appears as small dark marks along card edges",
                "Compare all four edges for consistency",
                "Edge condition affects roughly 15% of overall grade determination"
            ]
        },
        {
            "id": "overall-1",
            "difficulty": "intermediate",
            "category": "Overall Assessment",
            "question": "Given excellent centering (60/40 horizontal, 60/40 vertical), pristine surface, sharp corners, and clean edges, what would be the estimated grade?",
            "image_description": "Card showing all optimal conditions",
            "options": [
                {"text": "9.5 - Gem Mint (Near Perfect)", "value": "9.5", "correct": True},
                {"text": "9 - Mint", "value": "9", "correct": False},
                {"text": "10 - Gem Mint (Perfect)", "value": "10", "correct": False},
                {"text": "8.5 - Near Mint Plus", "value": "8.5", "correct": False}
            ],
            "explanation": "With all factors at their best, this card would achieve 9.5. PSA 10 (perfect) is extraordinarily rare and requires flawless condition in every aspect. 9.5 represents near-perfect condition.",
            "points": 15,
            "tips": [
                "PSA 10 is exceptionally rare - fewer than 1% of vintage cards grade 10",
                "9.5 is the most common grade for extremely high-quality cards",
                "Even minor imperfections drop cards to 9 or below",
                "Professional graders have very strict PSA 10 standards"
            ]
        },
        {
            "id": "investment-1",
            "difficulty": "advanced",
            "category": "Market & Investment",
            "question": "A vintage card projects to grade 9.5-9 with estimated value $8,500-$12,000. The grading fee is $200 and turnaround is 2 weeks. Should you submit?",
            "image_description": "Vintage card with strong grading potential",
            "options": [
                {"text": "Yes - Expected mid-point value ($10,250) far exceeds grading cost", "value": "submit", "correct": True},
                {"text": "No - Wait for card value to increase further", "value": "wait", "correct": False},
                {"text": "No - Grading fee is too high", "value": "fee-too-high", "correct": False},
                {"text": "Yes - Always grade high-potential cards regardless of value", "value": "always", "correct": False}
            ],
            "explanation": "Yes, this is a strong submission candidate. The expected value of $10,250 (mid-point) significantly exceeds the $200 grading fee, providing $10,050 in net value. The risk/reward ratio is favorable. However, market conditions and your timeline should also factor into the decision.",
            "points": 20,
            "tips": [
                "Only submit cards where projected value substantially exceeds fees",
                "Calculate ROI: (Expected Value - Cost) / Cost",
                "Consider market conditions and demand for the specific card",
                "Premium cards (40+ years old) generally justify grading costs",
                "Recent cards need higher projected values to justify grading"
            ]
        },
        {
            "id": "defects-1",
            "difficulty": "intermediate",
            "category": "Defect Recognition",
            "question": "You notice a small discoloration mark on the card's surface. How would you classify this?",
            "image_description": "Card with minor print spot",
            "options": [
                {"text": "Print spot - manufacturing defect affecting grade", "value": "print-spot", "correct": True},
                {"text": "Dust mark - doesn't affect grade", "value": "dust", "correct": False},
                {"text": "Natural card variation - acceptable", "value": "natural", "correct": False},
                {"text": "Cannot determine without magnification", "value": "unknown", "correct": False}
            ],
            "explanation": "This is a print spot - a manufacturing defect that occurred during the printing process. Print spots are permanent marks that reduce the card's grade. They must be reported and factored into the grade assessment.",
            "points": 15,
            "tips": [
                "Print spots are small dots or discoloration marks from printing",
                "They are permanent and cannot be cleaned off",
                "Even single small print spots impact grade determination",
                "Compare suspected spots to magnified reference images"
            ]
        },
        {
            "id": "comparison-1",
            "difficulty": "advanced",
            "category": "Professional Standards",
            "question": "You have three cards with identical grades of 9. Which factor most likely explains the significant price difference in the market?",
            "image_description": "Three PSA 9 cards with different market values",
            "options": [
                {"text": "Card rarity, age, and historical significance", "value": "rarity", "correct": True},
                {"text": "PSA grading year (older grades are more valuable)", "value": "year", "correct": False},
                {"text": "Slab condition (cracks or discoloration)", "value": "slab", "correct": False},
                {"text": "Card size variation", "value": "size", "correct": False}
            ],
            "explanation": "Market value is primarily driven by card rarity, age, and historical significance - not the grade alone. A 1952 Mickey Mantle PSA 9 is worth significantly more than a 1990 common player PSA 9. The grade ensures quality but rarity determines value.",
            "points": 20,
            "tips": [
                "PSA grade indicates condition, not rarity or value",
                "Older, rarer cards command premium prices",
                "Common cards are worth less regardless of high grade",
                "Historical significance (Hall of Famers, rookies) affects value",
                "Current market demand fluctuates independently of grade"
            ]
        },
        {
            "id": "ethics-1",
            "difficulty": "advanced",
            "category": "Professional Ethics",
            "question": "You notice a card has significant defects but the owner wants to submit it anyway. What should you do?",
            "image_description": "Card with visible wear and defects",
            "options": [
                {"text": "Advise them honestly about realistic grade expectations and costs", "value": "honest", "correct": True},
                {"text": "Encourage submission to maximize your analysis fee", "value": "encourage", "correct": False},
                {"text": "Refuse to analyze cards with visible defects", "value": "refuse", "correct": False},
                {"text": "Let them decide without input", "value": "neutral", "correct": False}
            ],
            "explanation": "Professional ethics require honest assessment and guidance. Help the owner understand that this card will likely grade 5-6, costing $100-200 for a card worth $50-100. Your credibility and their trust are more valuable than a single analysis fee.",
            "points": 20,
            "tips": [
                "Build long-term customer trust through honest recommendations",
                "Explain that poor grades hurt their collection value",
                "Guide them toward cards with better grading potential",
                "Your reputation determines your business success",
                "One bad recommendation can damage trust permanently"
            ]
        }
    ]

    def __init__(self):
        self.user_scores = {}
        self.user_progress = {}

    def get_all_questions(self, difficulty: Optional[str] = None, category: Optional[str] = None):
        """Get questions filtered by difficulty and category."""
        questions = self.QUESTIONS

        if difficulty:
            questions = [q for q in questions if q.get("difficulty") == difficulty]

        if category:
            questions = [q for q in questions if q.get("category") == category]

        return questions

    def get_question(self, question_id: str):
        """Get a single question by ID."""
        for q in self.QUESTIONS:
            if q["id"] == question_id:
                return q
        return None

    def get_quiz_sequence(self, count: int = 5, difficulty: str = "mixed"):
        """Get a sequence of questions for a quiz attempt."""
        if difficulty == "mixed":
            questions = self.QUESTIONS
        else:
            questions = [q for q in self.QUESTIONS if q.get("difficulty") == difficulty]

        # Shuffle and take first N
        import random
        selected = random.sample(questions, min(count, len(questions)))

        # Return questions without exposing correct answers
        return [
            {
                "id": q["id"],
                "difficulty": q["difficulty"],
                "category": q["category"],
                "question": q["question"],
                "options": [{"text": opt["text"], "value": opt["value"]} for opt in q["options"]],
                "points": q["points"]
            }
            for q in selected
        ]

    def check_answer(self, question_id: str, selected_value: str):
        """Check if answer is correct and return feedback."""
        question = self.get_question(question_id)
        if not question:
            return {"error": "Question not found"}

        for option in question["options"]:
            if option["value"] == selected_value:
                is_correct = option["correct"]
                return {
                    "question_id": question_id,
                    "correct": is_correct,
                    "selected": selected_value,
                    "points": question["points"] if is_correct else 0,
                    "explanation": question["explanation"],
                    "tips": question["tips"],
                    "correct_option": next((opt["value"] for opt in question["options"] if opt["correct"]), None)
                }

        return {"error": "Invalid option selected"}

    def save_score(self, user_id: str, score: int, total: int, difficulty: str, questions_answered: list):
        """Save user's quiz score."""
        if user_id not in self.user_scores:
            self.user_scores[user_id] = []

        self.user_scores[user_id].append({
            "timestamp": datetime.now().isoformat(),
            "score": score,
            "total": total,
            "percentage": round((score / total) * 100, 1) if total > 0 else 0,
            "difficulty": difficulty,
            "questions": questions_answered
        })

        return self.get_user_stats(user_id)

    def get_user_stats(self, user_id: str):
        """Get user's overall statistics."""
        if user_id not in self.user_scores or not self.user_scores[user_id]:
            return {
                "user_id": user_id,
                "total_quizzes": 0,
                "total_points": 0,
                "average_percentage": 0,
                "best_score": None,
                "streak": 0,
                "levels_completed": []
            }

        scores = self.user_scores[user_id]
        total_points = sum(s["score"] for s in scores)
        percentages = [s["percentage"] for s in scores]
        average = sum(percentages) / len(percentages) if percentages else 0

        # Calculate streak (consecutive passing scores)
        streak = 0
        for score in reversed(scores):
            if score["percentage"] >= 70:
                streak += 1
            else:
                break

        return {
            "user_id": user_id,
            "total_quizzes": len(scores),
            "total_points": total_points,
            "average_percentage": round(average, 1),
            "best_score": max((s["score"] for s in scores), default=0),
            "last_quiz": scores[-1]["timestamp"] if scores else None,
            "streak": streak,
            "breakdown_by_difficulty": self._get_difficulty_breakdown(scores),
            "breakdown_by_category": self._get_category_breakdown(scores)
        }

    def _get_difficulty_breakdown(self, scores):
        """Get breakdown of scores by difficulty."""
        breakdown = {}
        for score in scores:
            diff = score["difficulty"]
            if diff not in breakdown:
                breakdown[diff] = {"count": 0, "total_points": 0, "avg_percentage": 0}
            breakdown[diff]["count"] += 1
            breakdown[diff]["total_points"] += score["score"]

        for diff in breakdown:
            count = breakdown[diff]["count"]
            breakdown[diff]["avg_percentage"] = round(breakdown[diff]["total_points"] / (count * 100) * 100, 1) if count > 0 else 0

        return breakdown

    def _get_category_breakdown(self, scores):
        """Get breakdown of performance by category."""
        breakdown = {}
        for score in scores:
            for q_id in score.get("questions", []):
                question = self.get_question(q_id)
                if not question:
                    continue
                cat = question["category"]
                if cat not in breakdown:
                    breakdown[cat] = {"questions": 0, "correct": 0}
                breakdown[cat]["questions"] += 1

        return breakdown

    def get_leaderboard(self, limit: int = 10):
        """Get top scorers leaderboard."""
        stats = []
        for user_id, scores in self.user_scores.items():
            if not scores:
                continue
            total_points = sum(s["score"] for s in scores)
            percentages = [s["percentage"] for s in scores]
            avg = sum(percentages) / len(percentages) if percentages else 0
            stats.append({
                "user_id": user_id,
                "total_points": total_points,
                "quizzes": len(scores),
                "average_percentage": round(avg, 1)
            })

        # Sort by total points descending
        stats.sort(key=lambda x: x["total_points"], reverse=True)
        return stats[:limit]

    def get_categories(self):
        """Get all available categories."""
        categories = set()
        for q in self.QUESTIONS:
            categories.add(q["category"])
        return sorted(list(categories))

    def get_difficulties(self):
        """Get all available difficulty levels."""
        difficulties = set()
        for q in self.QUESTIONS:
            difficulties.add(q["difficulty"])
        return sorted(list(difficulties))


# Global instance
grading_challenge = GradingChallenge()
