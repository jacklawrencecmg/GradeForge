"""Interactive Grading Tools - Centering Calculator, Corner Assessor, Surface Analyzer, Edge Evaluator"""
import math

class CenteringCalculator:
    """Calculate and visualize card centering ratios."""

    @staticmethod
    def calculate_ratio(left_border: float, right_border: float):
        """Calculate centering ratio from border measurements."""
        total = left_border + right_border
        if total == 0:
            return None, None

        left_percent = (left_border / total) * 100
        right_percent = (right_border / total) * 100

        return {
            "left_border": left_border,
            "right_border": right_border,
            "ratio": f"{round(left_percent)}/{round(right_percent)}",
            "left_percent": round(left_percent),
            "right_percent": round(right_percent),
            "psa10_eligible": left_percent >= 55 and left_percent <= 65,
            "assessment": CenteringCalculator.assess_centering(left_percent),
            "visualization": CenteringCalculator.create_visualization(left_percent, right_percent)
        }

    @staticmethod
    def assess_centering(left_percent: float):
        """Assess centering quality."""
        if 55 <= left_percent <= 65:
            return {
                "grade_impact": "PSA 10 Eligible",
                "description": "Excellent centering within PSA specifications",
                "confidence": "High"
            }
        elif 50 <= left_percent <= 70:
            return {
                "grade_impact": "PSA 9",
                "description": "Good centering, slight misalignment acceptable",
                "confidence": "Medium"
            }
        elif 40 <= left_percent <= 80:
            return {
                "grade_impact": "PSA 8",
                "description": "Noticeable centering issue affecting grade",
                "confidence": "Medium"
            }
        else:
            return {
                "grade_impact": "PSA 7 or Below",
                "description": "Significant centering problem",
                "confidence": "Low"
            }

    @staticmethod
    def create_visualization(left: float, right: float):
        """Create visual representation of centering."""
        total = left + right if (left + right) > 0 else 100
        left_pct = (left / total) * 100
        right_pct = (right / total) * 100

        return {
            "left_width": round(left_pct),
            "right_width": round(right_pct),
            "centered": abs(left_pct - 50) < 10
        }


class CornerAssessor:
    """Assess corner condition and wear."""

    CORNER_GRADES = {
        "sharp": {
            "score": 10,
            "description": "Sharp, well-defined corners - no visible wear",
            "psa_impact": "Supports PSA 10",
            "recommendations": ["Maintain current storage conditions", "Handle with care"]
        },
        "slight_rounding": {
            "score": 9,
            "description": "Minimal rounding from normal handling",
            "psa_impact": "Supports PSA 9",
            "recommendations": ["Avoid further handling", "Use protective sleeves"]
        },
        "moderate_rounding": {
            "score": 8,
            "description": "Visible rounding on one or more corners",
            "psa_impact": "Limits to PSA 8",
            "recommendations": ["Do not handle unnecessarily", "Professional grading still worthwhile"]
        },
        "heavy_rounding": {
            "score": 7,
            "description": "Significant rounding visible on multiple corners",
            "psa_impact": "Limits to PSA 7 or below",
            "recommendations": ["Reconsider grading investment", "Focus on rarity of card"]
        },
        "creased": {
            "score": 4,
            "description": "Creasing or damage to corners",
            "psa_impact": "Severely limits grade",
            "recommendations": ["Grading not recommended", "Card value severely impacted"]
        }
    }

    @staticmethod
    def assess_corners(condition: str, affected_corners: int = 1):
        """Assess corner condition."""
        if condition not in CornerAssessor.CORNER_GRADES:
            return {"error": "Invalid corner condition"}

        grade_data = CornerAssessor.CORNER_GRADES[condition].copy()
        grade_data["affected_corners"] = affected_corners
        grade_data["overall_impact"] = f"This corner condition affects {affected_corners} of 4 corners"

        return grade_data


class SurfaceAnalyzer:
    """Analyze card surface condition and defects."""

    SURFACE_DEFECTS = {
        "pristine": {
            "severity": 0,
            "description": "No visible defects",
            "examples": ["Clean, unmarked surface", "No print spots", "No scratches"],
            "psa_impact": "Supports PSA 10",
            "grade_adjustment": 0
        },
        "minor_print_spots": {
            "severity": 1,
            "description": "Very small print spots visible under magnification",
            "examples": ["Single small dot", "Barely visible imperfection"],
            "psa_impact": "Limits to PSA 9",
            "grade_adjustment": -1
        },
        "print_spots": {
            "severity": 2,
            "description": "Visible print spots or manufacturing defects",
            "examples": ["Multiple small dots", "Noticeable discoloration"],
            "psa_impact": "Limits to PSA 8",
            "grade_adjustment": -2
        },
        "scratches": {
            "severity": 3,
            "description": "Light surface scratches visible",
            "examples": ["Thin line marks", "Light wear visible"],
            "psa_impact": "Limits to PSA 7",
            "grade_adjustment": -3
        },
        "heavy_wear": {
            "severity": 4,
            "description": "Heavy surface wear, multiple defects",
            "examples": ["Multiple scratches", "Significant discoloration"],
            "psa_impact": "Severely limits grade",
            "grade_adjustment": -4
        }
    }

    @staticmethod
    def analyze_surface(defect_type: str, number_of_defects: int = 1):
        """Analyze surface condition."""
        if defect_type not in SurfaceAnalyzer.SURFACE_DEFECTS:
            return {"error": "Invalid defect type"}

        defect_data = SurfaceAnalyzer.SURFACE_DEFECTS[defect_type].copy()
        defect_data["defect_count"] = number_of_defects
        defect_data["total_grade_impact"] = defect_data["grade_adjustment"] * number_of_defects

        return defect_data


class EdgeEvaluator:
    """Evaluate edge condition and quality."""

    EDGE_CONDITIONS = {
        "clean": {
            "score": 10,
            "description": "Clean edges with no visible wear or spotting",
            "condition": "Pristine",
            "psa_impact": "Supports PSA 10",
            "recommendations": ["Excellent condition", "High grading potential"]
        },
        "minor_spotting": {
            "score": 9,
            "description": "Very minor edge spotting barely visible",
            "condition": "Near Perfect",
            "psa_impact": "Supports PSA 9",
            "recommendations": ["Good grading candidate", "Minor defect won't significantly affect grade"]
        },
        "spotting": {
            "score": 8,
            "description": "Visible edge spotting on one or more edges",
            "condition": "Good",
            "psa_impact": "Limits to PSA 8",
            "recommendations": ["Acceptable for grading", "Spotting will affect final grade"]
        },
        "heavy_spotting": {
            "score": 7,
            "description": "Heavy edge spotting across multiple edges",
            "condition": "Fair",
            "psa_impact": "Limits to PSA 7 or below",
            "recommendations": ["Consider card rarity before grading", "May not be worth grading cost"]
        },
        "dark_edges": {
            "score": 6,
            "description": "Very dark edges with significant discoloration",
            "condition": "Poor",
            "psa_impact": "Severely limits grade",
            "recommendations": ["Unlikely to grade above PSA 6", "Rarity must justify cost"]
        }
    }

    @staticmethod
    def evaluate_edges(condition: str, edges_affected: list = None):
        """Evaluate edge condition."""
        if condition not in EdgeEvaluator.EDGE_CONDITIONS:
            return {"error": "Invalid edge condition"}

        edge_data = EdgeEvaluator.EDGE_CONDITIONS[condition].copy()

        if edges_affected is None:
            edges_affected = ["all"]

        edge_data["edges_affected"] = edges_affected
        edge_data["overall_assessment"] = f"Edges show {condition} condition, affecting {len(edges_affected)} edge(s)"

        return edge_data


class GradingToolsCalculator:
    """Combined grading assessment tool."""

    @staticmethod
    def calculate_overall_grade(centering_score: int, corner_score: int,
                               surface_score: int, edge_score: int):
        """Calculate overall PSA grade from component scores."""
        # PSA grade is determined by the lowest component (worst factor)
        min_score = min(centering_score, corner_score, surface_score, edge_score)

        # PSA 10: All components 10
        # PSA 9.5: All components 9.5 or higher
        # PSA 9: All components 9 or higher
        # etc.

        grades = {
            10: "PSA 10 - Gem Mint",
            9: "PSA 9 - Mint",
            8: "PSA 8 - Near Mint/Mint",
            7: "PSA 7 - Near Mint",
            6: "PSA 6 - Excellent/Mint",
            5: "PSA 5 - Excellent",
            4: "PSA 4 - Very Good/Excellent",
            3: "PSA 3 - Very Good",
            2: "PSA 2 - Good",
            1: "PSA 1 - Poor"
        }

        return {
            "component_scores": {
                "centering": centering_score,
                "corners": corner_score,
                "surface": surface_score,
                "edges": edge_score
            },
            "limiting_factor": min_score,
            "projected_grade": min_score,
            "grade_description": grades.get(min_score, "Unknown"),
            "assessment": "The lowest component score determines the final PSA grade"
        }

    @staticmethod
    def grade_distribution_analysis(cards: list):
        """Analyze grade distribution across multiple cards."""
        if not cards:
            return {"error": "No cards provided"}

        grades = [c.get("grade", 0) for c in cards]
        average_grade = sum(grades) / len(grades)

        return {
            "total_cards": len(cards),
            "average_grade": round(average_grade, 1),
            "highest_grade": max(grades),
            "lowest_grade": min(grades),
            "psa10_count": len([g for g in grades if g == 10]),
            "psa9_plus_count": len([g for g in grades if g >= 9]),
            "quality_distribution": {
                "exceptional": len([g for g in grades if g >= 9.5]),
                "excellent": len([g for g in grades if 9 <= g < 9.5]),
                "great": len([g for g in grades if 8 <= g < 9]),
                "good": len([g for g in grades if g < 8])
            }
        }


# Global instances
centering_calculator = CenteringCalculator()
corner_assessor = CornerAssessor()
surface_analyzer = SurfaceAnalyzer()
edge_evaluator = EdgeEvaluator()
grading_tools = GradingToolsCalculator()
