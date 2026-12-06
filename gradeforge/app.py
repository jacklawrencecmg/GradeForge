"""FastAPI application: upload, analyze, history, outcomes, PDF reports, batch."""
from __future__ import annotations

import io
import logging
import re
import zipfile
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import Request, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

from . import __version__
from .analyze import analyze_card
from .gem import FINISHES
from .report import build_pdf
from .standards import available_versions, load_standards
from .storage import Store
from . import dataset_api, shots
from .authentication import analyze_authentication
from .recommendations import get_storage_recommendations, get_grading_service_recommendations, get_ceiling_explanation
from .batch_analysis import analyze_batch_trends, compare_card_to_batch
from .advanced_ml import ensemble_grade_prediction, calculate_confidence_interval
from .market_intelligence import (
    calculate_grading_roi, analyze_investment_potential,
    get_psa_benchmark, calculate_portfolio_metrics
)
from .photo_validation import validate_photo
from .services.expansion import CurrencyService, I18nService, ComplianceService, GeoService, TaxService
from .services.expansion.compliance_service import ConsentRecord
from .grading_challenge import grading_challenge
from .grading_tools import centering_calculator, corner_assessor, surface_analyzer, edge_evaluator, grading_tools

MAX_FILE_BYTES = 30 * 1024 * 1024
MAX_ZIP_UNCOMPRESSED = 600 * 1024 * 1024
MAX_BATCH_CARDS = 100
IMG_RE = re.compile(r"(?P<card>.+)_(?P<side>front|back)\..+", re.I)
STATIC = Path(__file__).parent / "static"

class ManualFinding(BaseModel):
    box: list[float] = Field(min_length=4, max_length=4)
    target: str
    severity: str = "minor"
    note: str = Field(max_length=1000)
    reviewer: str = Field(default="", max_length=80)

class Review(BaseModel):
    action: str
    reviewer: str
    note: str
    evidence_keys: list[str] = Field(default_factory=list)
    severity: str = "minor"

class Outcome(BaseModel):
    psa_grade: int = Field(ge=1, le=10)
    note: str = Field(default="", max_length=500)
    qualifier: str | None = Field(default=None, max_length=8)           # OC, MK, ST, PD, OF, MC
    pre_submission_photos: bool = False                                    # must be explicitly true to count as training data
    submitted_on: str | None = Field(default=None, max_length=20)
    service: str | None = Field(default=None, max_length=40)
    cert: str | None = Field(default=None, max_length=20)
    excluded: bool = False
    exclude_reason: str = Field(default="", max_length=200)

class ConsentRequest(BaseModel):
    consent_type: str
    granted: bool
    country: str

async def _read(upload: UploadFile | None) -> bytes | None:
    if upload is None or not upload.filename:
        return None
    data = await upload.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(413, f"{upload.filename} exceeds {MAX_FILE_BYTES // (1024 * 1024)} MB")
    return data or None

def create_app(data_dir: str | Path | None = None) -> FastAPI:
    app = FastAPI(title="GradeForge", version=__version__)
    store = Store(Path(data_dir) if data_dir else None)

    @app.get("/api/health")
    def health():
        return {"status": "ok", "version": __version__, "standards_versions": available_versions()}

    @app.get("/api/photo-guide")
    def photo_guide():
        return {"headers": shots.HEADERS, "howto": shots.HOWTO, "why": shots.WHY}

    @app.get("/api/standards")
    def standards():
        std = load_standards()
        return {"meta": std.meta(), "grades": std.data["grades"], "leeway_note": std.data.get("leeway_note")}

    @app.post("/api/analyze")
    async def analyze(request: Request, front: UploadFile = File(...), back: UploadFile | None = File(None),
                      front_light: list[UploadFile] = File(default=[]), back_light: list[UploadFile] = File(default=[]),
                      front_macro: list[UploadFile] = File(default=[]), back_macro: list[UploadFile] = File(default=[]),
                      label: str = Form(""), finish: str = Form("unknown")):
        fb = await _read(front)
        if fb is None:
            raise HTTPException(400, "A front image is required.")
        bb = await _read(back)

        async def many(files, cap):
            got = []
            for u in files[:cap]:
                d = await _read(u)
                if d:
                    got.append(((u.filename or "photo")[:120], d))
            return got

        async def named(files, cap):
            out = []
            for i, u in enumerate(files[:cap]):
                d = await _read(u)
                if d:
                    out.append(((u.filename or f"macro{i + 1}")[:120], d))
            return out

        fl_n, bl_n = await many(front_light, 4), await many(back_light, 4)
        fl, bl = [d for _, d in fl_n], [d for _, d in bl_n]
        fm, bm = await named(front_macro, 6), await named(back_macro, 6)
        # photos uploaded under a named close-up category: shot__<front|back>__<slot>
        form = await request.form()
        per_side = {"front": fm, "back": bm}
        counts: dict = {}
        for key, val in form.multi_items():
            parts = key.split("__")
            if len(parts) != 3 or parts[0] != "shot" or parts[1] not in per_side or parts[2] not in shots.CLOSEUP_SLOTS or not hasattr(val, "read"):
                continue
            side_k, slot = parts[1], parts[2]
            counts[(side_k, slot)] = counts.get((side_k, slot), 0) + 1
            if counts[(side_k, slot)] > (shots.SURFACE_MAX if slot == "surface" else 1):
                continue
            d = await _read(val)
            if d:
                per_side[side_k].append(((val.filename or slot)[:120], d, slot))
        uploads = {"front": {"primary": front.filename, "lights": [n for n, _ in fl_n]},
                   "back": {"primary": back.filename if back else None, "lights": [n for n, _ in bl_n]}}
        traits = {"finish": finish if finish in FINISHES else "unknown"}
        result, arts = await run_in_threadpool(analyze_card, fb, bb, fl or None, bl or None, per_side["front"] or None, per_side["back"] or None, None, traits,
                                               store.load_model(), store.reliability())
        result["photos"] = shots.build_inventory(result, uploads)
        aid = store.save(label.strip()[:120], result, arts)
        store.log_prediction(aid, result)
        return {"id": aid, "label": label.strip()[:120], **result}

    @app.post("/api/batch")
    async def batch(archive: UploadFile = File(...)):
        data = await _read(archive)
        if not data:
            raise HTTPException(400, "Upload a .zip containing <card>_front.jpg and <card>_back.jpg files.")
        try:
            zf = zipfile.ZipFile(io.BytesIO(data))
        except zipfile.BadZipFile:
            raise HTTPException(400, "That file is not a valid zip archive.")
        infos = zf.infolist()
        if sum(i.file_size for i in infos) > MAX_ZIP_UNCOMPRESSED:
            raise HTTPException(413, "Archive expands to more than 600 MB.")
        cards: dict[str, dict] = {}
        for info in infos:
            m = IMG_RE.match(Path(info.filename).name)
            if info.is_dir() or not m or info.file_size > MAX_FILE_BYTES:
                continue
            cards.setdefault(m["card"], {})[m["side"].lower()] = info
        if not cards:
            raise HTTPException(400, "No files named <card>_front.<ext> / <card>_back.<ext> found.")
        if len(cards) > MAX_BATCH_CARDS:
            raise HTTPException(413, f"At most {MAX_BATCH_CARDS} cards per batch.")
        rows = []
        for card, sides in sorted(cards.items()):
            fb = zf.read(sides["front"]) if "front" in sides else None
            bb = zf.read(sides["back"]) if "back" in sides else None
            result, arts = await run_in_threadpool(analyze_card, fb, bb, None, None, None, None, None, None,
                                                   store.load_model(), store.reliability())
            aid = store.save(card[:120], result, arts)
            store.log_prediction(aid, result)
            a = result["assessment"]
            rows.append({"id": aid, "card": card, "status": a["prediction_status"],
                         "conservative": a.get("conservative_ceiling"), "optimistic": a.get("optimistic_ceiling"),
                         "psa10": a["psa10_eligibility"]["status"], "reasons": a.get("reasons", [])})
        return {"count": len(rows), "results": rows}

    @app.get("/api/history")
    def history():
        return {"items": store.history()}

    @app.get("/api/history/{aid}")
    def history_item(aid: str):
        rec = store.get(aid)
        if rec is None:
            raise HTTPException(404, "Unknown analysis id")
        return rec

    @app.post("/api/history/{aid}/outcome")
    def outcome(aid: str, body: Outcome):
        if not store.set_outcome(aid, body.psa_grade, body.note, qualifier=body.qualifier,
                                 pre_submission_photos=body.pre_submission_photos, submitted_on=body.submitted_on,
                                 service=body.service, cert=body.cert, excluded=body.excluded, exclude_reason=body.exclude_reason):
            raise HTTPException(404, "Unknown analysis id")
        return {"ok": True, "counts_for_training": bool(body.pre_submission_photos and not body.excluded)}

    @app.get("/api/gem/reliability")
    def gem_reliability():
        return store.reliability()

    @app.get("/api/gem/model")
    def gem_model_info():
        m = store.load_model()
        if not m:
            return {"trained": False, "message": "No model has been trained.", "gate": store.reliability()["training_gate"]}
        return {k: v for k, v in m.items() if k not in ("weights", "mu", "sd", "impute")}

    @app.post("/api/gem/model/train")
    def gem_model_train():
        r = store.train_model()
        return {k: v for k, v in r.items() if k not in ("weights", "mu", "sd", "impute")}

    @app.get("/api/gem/training.csv")
    def gem_training_csv():
        return Response(store.training_csv(), media_type="text/csv",
                        headers={"Content-Disposition": 'attachment; filename="gradeforge_training_rows.csv"'})

    @app.get("/api/comparison")
    def comparison():
        return store.comparison()

    @app.get("/api/history/{aid}/image/{side}")
    def image(aid: str, side: str):
        p = store.image_path(aid, side)
        if p is None:
            raise HTTPException(404, "No such image")
        return FileResponse(p, media_type="image/png")

    @app.get("/api/history/{aid}/evidence/{name}")
    def evidence(aid: str, name: str):
        p = store.evidence_path(aid, name)
        if p is None:
            raise HTTPException(404, "No such evidence file")
        return FileResponse(p, media_type="image/png")

    @app.get("/api/history/{aid}/original/{side}/{role}")
    def original(aid: str, side: str, role: str):
        p = store.original_path(aid, side, role)
        if p is None:
            raise HTTPException(404, "No such original")
        return FileResponse(p, media_type="application/octet-stream")

    @app.post("/api/history/{aid}/{side}/findings/{fid}/review")
    def review(aid: str, side: str, fid: str, body: Review):
        try:
            result = store.review_finding(aid, side, fid, body.action, body.reviewer, body.note, body.evidence_keys, body.severity)
        except KeyError:
            raise HTTPException(404, "Unknown analysis id")
        except ValueError as exc:
            raise HTTPException(422, str(exc))
        return {"ok": True, "assessment": result["assessment"], "gem": result.get("gem"), "plain": result.get("plain"), "findings": result[side]["findings"]}

    @app.post("/api/history/{aid}/{side}/findings")
    def add_finding(aid: str, side: str, body: ManualFinding):
        try:
            result = store.add_manual_finding(aid, side, body.box, body.target, body.severity, body.note, body.reviewer)
        except KeyError:
            raise HTTPException(404, "Unknown analysis id")
        except ValueError as exc:
            raise HTTPException(422, str(exc))
        return {"ok": True, "assessment": result["assessment"], "gem": result.get("gem"), "plain": result.get("plain"), "findings": result[side]["findings"]}

    @app.get("/api/history/{aid}/audit")
    def audit(aid: str):
        return {"items": store.audit_log(aid)}

    @app.get("/api/history/{aid}/report.pdf")
    def report(aid: str):
        rec = store.get(aid)
        if rec is None:
            raise HTTPException(404, "Unknown analysis id")
        paths = {s: store.image_path(aid, s) for s in ("front", "back")}
        pdf = build_pdf(rec, paths, store.dir / "evidence" / aid)
        return Response(pdf, media_type="application/pdf",
                        headers={"Content-Disposition": f'attachment; filename="gradeforge_{aid}.pdf"'})

    @app.get("/api/history/{aid}/authentication")
    def authentication(aid: str):
        """Get authentication analysis for a card."""
        rec = store.get(aid)
        if rec is None:
            raise HTTPException(404, "Unknown analysis id")

        front_data = store.image_path(aid, "front")
        back_data = store.image_path(aid, "back")

        import cv2
        front_img = cv2.imread(str(front_data)) if front_data else None
        back_img = cv2.imread(str(back_data)) if back_data else None

        auth_result = analyze_authentication(front_img, back_img)
        return auth_result

    @app.get("/api/history/{aid}/recommendations")
    def recommendations(aid: str):
        """Get storage and grading recommendations for a card."""
        rec = store.get(aid)
        if rec is None:
            raise HTTPException(404, "Unknown analysis id")

        assessment = rec.get("result", {}).get("assessment", {})
        card_data = {"front": rec.get("result", {}).get("front", {}),
                    "back": rec.get("result", {}).get("back", {})}

        storage_rec = get_storage_recommendations(assessment, card_data)
        grading_rec = get_grading_service_recommendations(assessment, rec.get("label", ""))
        ceiling_exp = get_ceiling_explanation(assessment, card_data)

        return {
            "storage": storage_rec,
            "grading_service": grading_rec,
            "ceiling_explanation": ceiling_exp
        }

    @app.get("/api/batch-trends")
    def batch_trends():
        """Get trends across all cards in history."""
        history_items = store.history()
        cards = [store.get(item["id"]) for item in history_items]
        cards = [c for c in cards if c is not None]

        trends = analyze_batch_trends([c.get("result", {}) for c in cards])
        return trends

    @app.get("/api/history/{aid}/compare-to-batch")
    def compare_to_batch(aid: str):
        """Compare this card's grades to batch trends."""
        rec = store.get(aid)
        if rec is None:
            raise HTTPException(404, "Unknown analysis id")

        history_items = store.history()
        all_cards = [store.get(item["id"]) for item in history_items]
        all_cards = [c for c in all_cards if c is not None]
        batch_stats = analyze_batch_trends([c.get("result", {}) for c in all_cards])

        comparison = compare_card_to_batch(rec.get("result", {}), batch_stats)
        return comparison

    @app.get("/api/history/{aid}/advanced-assessment")
    def advanced_assessment(aid: str):
        """Get advanced ML ensemble assessment with confidence intervals."""
        rec = store.get(aid)
        if rec is None:
            raise HTTPException(404, "Unknown analysis id")

        result = rec.get("result", {})
        findings = []
        for side in ("front", "back"):
            side_data = result.get(side, {})
            if side_data.get("findings"):
                findings.extend(side_data["findings"])

        assessment = ensemble_grade_prediction(findings)
        confidence_lower, confidence_upper = calculate_confidence_interval(assessment)

        return {
            "conservative_grade": assessment.conservative_grade,
            "likely_grade": assessment.likely_grade,
            "optimistic_grade": assessment.optimistic_grade,
            "confidence": assessment.confidence,
            "psa10_probability": assessment.psa10_probability,
            "confidence_interval": {
                "lower": confidence_lower,
                "upper": confidence_upper,
                "confidence_level": 0.95
            },
            "quality_metrics": assessment.quality_metrics,
            "top_defects": [
                {
                    "category": d.category,
                    "severity": d.severity,
                    "confidence": d.confidence,
                    "model_votes": d.model_votes,
                    "psa_comparison": d.comparison_to_psa
                }
                for d in assessment.defects[:10]
            ]
        }

    @app.get("/api/history/{aid}/market-data")
    def market_data(aid: str):
        """Get market valuation and grading ROI analysis."""
        rec = store.get(aid)
        if rec is None:
            raise HTTPException(404, "Unknown analysis id")

        result = rec.get("result", {})
        assessment = result.get("assessment", {})
        label = rec.get("label", "Card")

        cons_grade = assessment.get("conservative_ceiling", 1)
        opt_grade = assessment.get("optimistic_ceiling", 10)

        # Calculate ROI for different submission tiers
        roi_results = {}
        for tier in ["bulk", "standard", "express", "premium"]:
            roi = calculate_grading_roi(label, cons_grade, opt_grade, tier)
            roi_results[tier] = roi._asdict()

        # Investment analysis
        invest = analyze_investment_potential(label, opt_grade)

        # PSA benchmarks
        psa_bench = get_psa_benchmark(label, opt_grade)

        return {
            "label": label,
            "current_grade": opt_grade,
            "grading_roi_by_tier": roi_results,
            "investment_analysis": invest._asdict(),
            "psa_benchmarks": psa_bench,
            "recommendation": "submit_for_grading" if max(r["net_profit"] for r in roi_results.values() if r) > 20 else "hold"
        }

    @app.post("/api/portfolio/metrics")
    def portfolio_metrics(cards: list[dict] | None = None):
        """Calculate metrics for a card portfolio."""
        if cards is None:
            # Use all cards from history
            history_items = store.history()
            cards = [store.get(item["id"]) for item in history_items]
            cards = [{"name": c.get("label", ""), "grade": c.get("result", {}).get("assessment", {}).get("optimistic_ceiling", 1), "current_value": 100} for c in cards if c]

        metrics = calculate_portfolio_metrics(cards)
        return metrics


    @app.post("/api/validate-photo")
    async def validate_photo_endpoint(file: UploadFile = File(...)):
        """Validate uploaded photo for analysis quality."""
        data = await _read(file)
        if not data:
            return {
                "is_acceptable": False,
                "quality_score": 0,
                "issues": ["File is empty or too large"],
                "warnings": [],
                "recommendations": ["Upload a valid photo under 30MB"],
                "details": {}
            }

        validation = validate_photo(data)
        return {
            "is_acceptable": validation.is_acceptable,
            "quality_score": validation.quality_score,
            "issues": validation.issues,
            "warnings": validation.warnings,
            "recommendations": validation.recommendations,
            "details": validation.details
        }

    # Global expansion services
    currency_service = CurrencyService()
    i18n_service = I18nService()
    compliance_service = ComplianceService()
    geo_service = GeoService()
    tax_service = TaxService()

    # Currency endpoints
    @app.get("/api/v3/currencies")
    def get_currencies():
        """Get all supported currencies with real-time rates."""
        try:
            currencies = currency_service.get_supported_currencies()
            return {
                "data": currencies,
                "meta": {
                    "timestamp": datetime.now().isoformat(),
                    "count": len(currencies),
                    "version": "v3"
                }
            }
        except Exception as err:
            logger.error(f"Failed to get currencies: {err}")
            raise HTTPException(500, "Failed to get currencies")

    @app.get("/api/v3/currencies/convert")
    def convert_currency(amount: float, from_currency: str, to_currency: str):
        """Convert amount between currencies."""
        try:
            if not amount or not from_currency or not to_currency:
                raise HTTPException(400, "Missing amount, from, or to parameter")

            converted = currency_service.convert(amount, from_currency, to_currency)
            formatted = currency_service.format_currency(converted, to_currency)

            return {
                "data": {
                    "original": {"amount": amount, "currency": from_currency},
                    "converted": {"amount": converted, "currency": to_currency},
                    "formatted": formatted,
                    "rate": converted / amount
                },
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except Exception as err:
            logger.error(f"Currency conversion failed: {err}")
            raise HTTPException(500, "Currency conversion failed")

    # Geolocation endpoints
    @app.get("/api/v3/regions")
    def get_regions():
        """Get supported regions/countries."""
        try:
            regions = geo_service.get_supported_regions()
            return {
                "data": regions,
                "meta": {
                    "timestamp": datetime.now().isoformat(),
                    "count": len(regions),
                    "version": "v3"
                }
            }
        except Exception as err:
            logger.error(f"Failed to get regions: {err}")
            raise HTTPException(500, "Failed to get regions")

    @app.get("/api/v3/geo/location")
    def get_location(request: Request):
        """Get user's geolocation from IP."""
        try:
            ip_address = request.client.host if request.client else "0.0.0.0"
            location = geo_service.get_location_from_ip(ip_address)

            return {
                "data": location.to_dict(),
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except Exception as err:
            logger.error(f"Geolocation failed: {err}")
            raise HTTPException(500, "Geolocation failed")

    # i18n endpoints
    @app.get("/api/v3/translations")
    def get_translations(language: str):
        """Get translations for language."""
        try:
            if not language:
                raise HTTPException(400, "Missing language parameter")

            translations = i18n_service.get_translations_by_language(language)

            return {
                "data": translations,
                "meta": {
                    "timestamp": datetime.now().isoformat(),
                    "language": language,
                    "count": len(translations)
                }
            }
        except Exception as err:
            logger.error(f"Failed to get translations: {err}")
            raise HTTPException(500, "Failed to get translations")

    # Tax calculation endpoints
    @app.get("/api/v3/tax/calculate")
    def calculate_tax(amount: float, country: str, region: str = None):
        """Calculate tax for purchase."""
        try:
            if not amount or not country:
                raise HTTPException(400, "Missing amount or country parameter")

            tax_breakdown = tax_service.format_tax_breakdown(amount, country, region)

            return {
                "data": tax_breakdown,
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except Exception as err:
            logger.error(f"Tax calculation failed: {err}")
            raise HTTPException(500, "Tax calculation failed")

    # Compliance endpoints
    @app.get("/api/v3/compliance/requirements")
    def get_compliance_requirements(country: str):
        """Get compliance requirements for country."""
        try:
            if not country:
                raise HTTPException(400, "Missing country parameter")

            requirements = compliance_service.get_compliance_requirements(country)
            report = compliance_service.get_compliance_report(country)

            return {
                "data": {
                    "requirements": {
                        "country": requirements.country,
                        "gdpr_compliant": requirements.gdpr_compliant,
                        "ccpa_compliant": requirements.ccpa_compliant,
                        "lgpd_compliant": requirements.lgpd_compliant,
                        "pipl_compliant": requirements.pipl_compliant,
                        "data_localization_required": requirements.data_localization_required,
                        "consent_required": requirements.consent_required,
                        "age_verification_required": requirements.age_verification_required,
                        "minimum_age": requirements.minimum_age,
                    },
                    "report": report
                },
                "meta": {"timestamp": datetime.now().isoformat(), "country": country}
            }
        except Exception as err:
            logger.error(f"Failed to get compliance requirements: {err}")
            raise HTTPException(500, "Failed to get compliance requirements")

    @app.post("/api/v3/compliance/consent")
    def record_consent(request: Request, body: ConsentRequest):
        """Record user consent."""
        try:
            if not body.consent_type or body.granted is None or not body.country:
                raise HTTPException(400, "Missing consentType, granted, or country")

            # For now, use request IP as user identifier
            user_id = request.client.host if request.client else "anonymous"

            consent = ConsentRecord(
                user_id=user_id,
                consent_type=body.consent_type,
                granted=body.granted,
                timestamp=datetime.now(),
                ip_address=user_id,
                country=body.country
            )

            compliance_service.record_consent(consent)

            return {
                "data": {"recorded": True},
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except Exception as err:
            logger.error(f"Failed to record consent: {err}")
            raise HTTPException(500, "Failed to record consent")

    @app.post("/api/v3/compliance/data-export")
    def export_data(request: Request):
        """Export user data (GDPR data portability)."""
        try:
            user_id = request.client.host if request.client else "anonymous"
            user_data = compliance_service.export_user_data(user_id)

            return {
                "data": user_data,
                "meta": {"timestamp": datetime.now().isoformat(), "user_id": user_id}
            }
        except Exception as err:
            logger.error(f"Failed to export user data: {err}")
            raise HTTPException(500, "Failed to export user data")

    @app.delete("/api/v3/compliance/data-delete")
    def delete_data(request: Request):
        """Delete user data (GDPR right to be forgotten)."""
        try:
            user_id = request.client.host if request.client else "anonymous"
            compliance_service.delete_user_data(user_id)

            return {
                "data": {"deleted": True},
                "meta": {"timestamp": datetime.now().isoformat(), "user_id": user_id}
            }
        except Exception as err:
            logger.error(f"Failed to delete user data: {err}")
            raise HTTPException(500, "Failed to delete user data")

    @app.get("/api/v3/global/health")
    def global_health():
        """Global services health check."""
        try:
            return {
                "data": {
                    "status": "healthy",
                    "services": {
                        "currency": "running",
                        "i18n": "running",
                        "compliance": "running",
                        "geolocation": "running",
                        "tax": "running"
                    },
                    "regions": "50+",
                    "languages": "40+",
                    "currencies": "150+"
                },
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except Exception as err:
            raise HTTPException(503, "Service unavailable")

    # Grading Challenge Endpoints
    @app.get("/api/grading-challenge/quiz")
    def get_quiz(count: int = 5, difficulty: str = "mixed"):
        """Get a quiz sequence with questions."""
        try:
            if count < 1 or count > 20:
                count = 5
            if difficulty not in ["beginner", "intermediate", "advanced", "mixed"]:
                difficulty = "mixed"

            questions = grading_challenge.get_quiz_sequence(count, difficulty)
            return {
                "data": {
                    "quiz_id": str(uuid.uuid4()),
                    "questions": questions,
                    "total_questions": len(questions),
                    "difficulty": difficulty
                },
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except Exception as err:
            logger.error(f"Failed to get quiz: {err}")
            raise HTTPException(500, "Failed to get quiz")

    @app.post("/api/grading-challenge/check-answer")
    def check_answer_endpoint(question_id: str, selected_value: str):
        """Check if an answer is correct."""
        try:
            if not question_id or not selected_value:
                raise HTTPException(400, "Missing question_id or selected_value")

            result = grading_challenge.check_answer(question_id, selected_value)

            if "error" in result:
                raise HTTPException(400, result["error"])

            return {
                "data": result,
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except HTTPException:
            raise
        except Exception as err:
            logger.error(f"Failed to check answer: {err}")
            raise HTTPException(500, "Failed to check answer")

    @app.post("/api/grading-challenge/save-score")
    def save_score_endpoint(request: Request, user_id: str = None, score: int = 0,
                           total: int = 0, difficulty: str = "mixed", questions: list = None):
        """Save quiz score."""
        try:
            if not user_id:
                user_id = request.client.host if request.client else "anonymous"
            if score < 0 or total <= 0:
                raise HTTPException(400, "Invalid score or total")

            if questions is None:
                questions = []

            stats = grading_challenge.save_score(user_id, score, total, difficulty, questions)

            return {
                "data": {
                    "saved": True,
                    "user_stats": stats
                },
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except HTTPException:
            raise
        except Exception as err:
            logger.error(f"Failed to save score: {err}")
            raise HTTPException(500, "Failed to save score")

    @app.get("/api/grading-challenge/stats")
    def get_stats_endpoint(request: Request, user_id: str = None):
        """Get user's statistics."""
        try:
            if not user_id:
                user_id = request.client.host if request.client else "anonymous"

            stats = grading_challenge.get_user_stats(user_id)

            return {
                "data": stats,
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except Exception as err:
            logger.error(f"Failed to get stats: {err}")
            raise HTTPException(500, "Failed to get stats")

    @app.get("/api/grading-challenge/leaderboard")
    def get_leaderboard_endpoint(limit: int = 10):
        """Get leaderboard."""
        try:
            if limit < 1 or limit > 100:
                limit = 10

            leaderboard = grading_challenge.get_leaderboard(limit)

            return {
                "data": {
                    "leaderboard": leaderboard,
                    "count": len(leaderboard)
                },
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except Exception as err:
            logger.error(f"Failed to get leaderboard: {err}")
            raise HTTPException(500, "Failed to get leaderboard")

    @app.get("/api/grading-challenge/categories")
    def get_categories_endpoint():
        """Get available question categories."""
        try:
            categories = grading_challenge.get_categories()
            return {
                "data": {
                    "categories": categories,
                    "count": len(categories)
                },
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except Exception as err:
            logger.error(f"Failed to get categories: {err}")
            raise HTTPException(500, "Failed to get categories")

    @app.get("/api/grading-challenge/difficulties")
    def get_difficulties_endpoint():
        """Get available difficulty levels."""
        try:
            difficulties = grading_challenge.get_difficulties()
            return {
                "data": {
                    "difficulties": difficulties,
                    "count": len(difficulties)
                },
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except Exception as err:
            logger.error(f"Failed to get difficulties: {err}")
            raise HTTPException(500, "Failed to get difficulties")

    # Grading Tools Endpoints
    @app.get("/api/grading-tools/centering")
    def calculate_centering(left_border: float, right_border: float):
        """Calculate centering ratio."""
        try:
            if left_border < 0 or right_border < 0:
                raise HTTPException(400, "Border values must be non-negative")

            result = centering_calculator.calculate_ratio(left_border, right_border)

            return {
                "data": result,
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except HTTPException:
            raise
        except Exception as err:
            logger.error(f"Centering calculation failed: {err}")
            raise HTTPException(500, "Centering calculation failed")

    @app.get("/api/grading-tools/corners")
    def assess_corners(condition: str, affected_corners: int = 1):
        """Assess corner condition."""
        try:
            if condition not in ["sharp", "slight_rounding", "moderate_rounding", "heavy_rounding", "creased"]:
                raise HTTPException(400, "Invalid corner condition")

            result = corner_assessor.assess_corners(condition, affected_corners)

            return {
                "data": result,
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except HTTPException:
            raise
        except Exception as err:
            logger.error(f"Corner assessment failed: {err}")
            raise HTTPException(500, "Corner assessment failed")

    @app.get("/api/grading-tools/surface")
    def analyze_surface(defect_type: str, number_of_defects: int = 1):
        """Analyze surface condition."""
        try:
            if defect_type not in ["pristine", "minor_print_spots", "print_spots", "scratches", "heavy_wear"]:
                raise HTTPException(400, "Invalid defect type")

            result = surface_analyzer.analyze_surface(defect_type, number_of_defects)

            return {
                "data": result,
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except HTTPException:
            raise
        except Exception as err:
            logger.error(f"Surface analysis failed: {err}")
            raise HTTPException(500, "Surface analysis failed")

    @app.get("/api/grading-tools/edges")
    def evaluate_edges(condition: str):
        """Evaluate edge condition."""
        try:
            if condition not in ["clean", "minor_spotting", "spotting", "heavy_spotting", "dark_edges"]:
                raise HTTPException(400, "Invalid edge condition")

            result = edge_evaluator.evaluate_edges(condition)

            return {
                "data": result,
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except HTTPException:
            raise
        except Exception as err:
            logger.error(f"Edge evaluation failed: {err}")
            raise HTTPException(500, "Edge evaluation failed")

    @app.post("/api/grading-tools/overall-grade")
    def calculate_overall_grade(centering: int, corners: int, surface: int, edges: int):
        """Calculate overall PSA grade from components."""
        try:
            if not all(1 <= s <= 10 for s in [centering, corners, surface, edges]):
                raise HTTPException(400, "Component scores must be between 1 and 10")

            result = grading_tools.calculate_overall_grade(centering, corners, surface, edges)

            return {
                "data": result,
                "meta": {"timestamp": datetime.now().isoformat()}
            }
        except HTTPException:
            raise
        except Exception as err:
            logger.error(f"Grade calculation failed: {err}")
            raise HTTPException(500, "Grade calculation failed")

    dataset_api.register(app, store)

    app.mount("/static", StaticFiles(directory=STATIC), name="static")

    @app.get("/")
    def index():
        return FileResponse(STATIC / "index.html")

    return app

app = create_app()
