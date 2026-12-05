"""Regional compliance service for GDPR, CCPA, LGPD, PIPL, APPI."""
import logging
from typing import Dict, Optional
from dataclasses import dataclass
from datetime import datetime

logger = logging.getLogger(__name__)


@dataclass
class ConsentRecord:
    """User consent record."""
    user_id: str
    consent_type: str  # 'gdpr', 'ccpa', 'marketing', 'analytics', 'cookies'
    granted: bool
    timestamp: datetime
    ip_address: str
    country: str


@dataclass
class ComplianceRequirements:
    """Compliance requirements for a country."""
    country: str
    gdpr_compliant: bool
    ccpa_compliant: bool
    lgpd_compliant: bool
    pipl_compliant: bool
    data_localization_required: bool
    consent_required: bool
    age_verification_required: bool
    minimum_age: int


class ComplianceService:
    """Regional Compliance Service for multi-jurisdiction support."""

    # Compliance requirements by country
    REQUIREMENTS = {
        "US": {
            "gdpr_compliant": False,
            "ccpa_compliant": True,
            "lgpd_compliant": False,
            "pipl_compliant": False,
            "appi_compliant": False,
            "data_localization_required": False,
            "consent_required": True,
            "age_verification_required": True,
            "minimum_age": 13,  # COPPA
        },
        "CA": {
            "gdpr_compliant": True,
            "ccpa_compliant": False,
            "lgpd_compliant": False,
            "pipl_compliant": False,
            "appi_compliant": False,
            "data_localization_required": False,
            "consent_required": True,
            "age_verification_required": True,
            "minimum_age": 13,
        },
        "GB": {
            "gdpr_compliant": True,
            "ccpa_compliant": False,
            "lgpd_compliant": False,
            "pipl_compliant": False,
            "appi_compliant": False,
            "data_localization_required": False,
            "consent_required": True,
            "age_verification_required": True,
            "minimum_age": 16,  # GDPR
        },
        "DE": {
            "gdpr_compliant": True,
            "ccpa_compliant": False,
            "lgpd_compliant": False,
            "pipl_compliant": False,
            "appi_compliant": False,
            "data_localization_required": False,
            "consent_required": True,
            "age_verification_required": True,
            "minimum_age": 16,
        },
        "FR": {
            "gdpr_compliant": True,
            "ccpa_compliant": False,
            "lgpd_compliant": False,
            "pipl_compliant": False,
            "appi_compliant": False,
            "data_localization_required": False,
            "consent_required": True,
            "age_verification_required": True,
            "minimum_age": 16,
        },
        "BR": {
            "gdpr_compliant": False,
            "ccpa_compliant": False,
            "lgpd_compliant": True,
            "pipl_compliant": False,
            "appi_compliant": False,
            "data_localization_required": True,
            "consent_required": True,
            "age_verification_required": True,
            "minimum_age": 18,
        },
        "CN": {
            "gdpr_compliant": False,
            "ccpa_compliant": False,
            "lgpd_compliant": False,
            "pipl_compliant": True,
            "appi_compliant": False,
            "data_localization_required": True,
            "consent_required": True,
            "age_verification_required": True,
            "minimum_age": 18,
        },
        "JP": {
            "gdpr_compliant": False,
            "ccpa_compliant": False,
            "lgpd_compliant": False,
            "pipl_compliant": False,
            "appi_compliant": True,
            "data_localization_required": False,
            "consent_required": True,
            "age_verification_required": True,
            "minimum_age": 18,
        },
        "IN": {
            "gdpr_compliant": False,
            "ccpa_compliant": False,
            "lgpd_compliant": False,
            "pipl_compliant": False,
            "appi_compliant": False,
            "data_localization_required": True,
            "consent_required": True,
            "age_verification_required": True,
            "minimum_age": 18,
        },
        "AU": {
            "gdpr_compliant": False,
            "ccpa_compliant": False,
            "lgpd_compliant": False,
            "pipl_compliant": False,
            "appi_compliant": False,
            "data_localization_required": False,
            "consent_required": True,
            "age_verification_required": True,
            "minimum_age": 13,
        },
    }

    # Store for consent records (in production, this would be a database)
    _consent_records = {}
    _opt_outs = {}

    def __init__(self):
        """Initialize compliance service."""
        pass

    async def get_compliance_requirements(self, country_code: str) -> ComplianceRequirements:
        """Get compliance requirements for country."""
        req = self.REQUIREMENTS.get(country_code)
        if not req:
            # Default compliance
            return ComplianceRequirements(
                country=country_code,
                gdpr_compliant=False,
                ccpa_compliant=False,
                lgpd_compliant=False,
                pipl_compliant=False,
                data_localization_required=False,
                consent_required=False,
                age_verification_required=True,
                minimum_age=13
            )

        return ComplianceRequirements(
            country=country_code,
            gdpr_compliant=req["gdpr_compliant"],
            ccpa_compliant=req["ccpa_compliant"],
            lgpd_compliant=req["lgpd_compliant"],
            pipl_compliant=req["pipl_compliant"],
            data_localization_required=req["data_localization_required"],
            consent_required=req["consent_required"],
            age_verification_required=req["age_verification_required"],
            minimum_age=req["minimum_age"]
        )

    async def record_consent(self, consent: ConsentRecord) -> None:
        """Record user consent."""
        if consent.user_id not in self._consent_records:
            self._consent_records[consent.user_id] = []

        self._consent_records[consent.user_id].append({
            "consent_type": consent.consent_type,
            "granted": consent.granted,
            "timestamp": consent.timestamp.isoformat(),
            "ip_address": consent.ip_address,
            "country": consent.country,
        })

        logger.info(f"Recorded consent: {consent.user_id} ({consent.consent_type})")

    async def has_consent(self, user_id: str, consent_type: str, country: str) -> bool:
        """Check if user has given consent."""
        requirements = await self.get_compliance_requirements(country)

        if not requirements.consent_required:
            return True  # No consent required

        if user_id not in self._consent_records:
            return False

        # Get latest consent record for this type
        records = self._consent_records[user_id]
        consent_records = [r for r in records if r["consent_type"] == consent_type]

        if not consent_records:
            return False

        # Sort by timestamp and get latest
        consent_records.sort(key=lambda r: r["timestamp"], reverse=True)
        return consent_records[0]["granted"]

    async def delete_user_data(self, user_id: str) -> None:
        """Delete user data (GDPR right to be forgotten)."""
        logger.info(f"Deleting user data for GDPR: {user_id}")

        # Remove consent records
        if user_id in self._consent_records:
            del self._consent_records[user_id]

        # Remove opt-outs
        if user_id in self._opt_outs:
            del self._opt_outs[user_id]

        logger.info(f"User data deleted: {user_id}")

    async def export_user_data(self, user_id: str) -> Dict:
        """Export user data (GDPR data portability)."""
        logger.info(f"Exporting user data for GDPR: {user_id}")

        return {
            "user_id": user_id,
            "consent_records": self._consent_records.get(user_id, []),
            "opt_outs": self._opt_outs.get(user_id, []),
            "exported_at": datetime.now().isoformat(),
            "data_format": "JSON"
        }

    async def record_opt_out(self, user_id: str, country: str) -> None:
        """Record user opt-out (CCPA)."""
        if user_id not in self._opt_outs:
            self._opt_outs[user_id] = []

        self._opt_outs[user_id].append({
            "country": country,
            "opt_out_type": "do_not_sell",
            "created_at": datetime.now().isoformat()
        })

        logger.info(f"Recorded opt-out: {user_id} ({country})")

    async def is_opted_out(self, user_id: str) -> bool:
        """Check if user opted out."""
        return user_id in self._opt_outs and len(self._opt_outs[user_id]) > 0

    async def verify_age(self, age: int, country: str) -> bool:
        """Verify age meets country requirements."""
        requirements = await self.get_compliance_requirements(country)
        return age >= requirements.minimum_age

    async def requires_data_localization(self, country: str) -> bool:
        """Check if data localization is required."""
        requirements = await self.get_compliance_requirements(country)
        return requirements.data_localization_required

    async def log_audit_trail(self, user_id: str, action: str, details: Dict) -> None:
        """Log compliance audit trail."""
        logger.info(f"Audit log: {user_id} - {action} - {details}")

    async def get_compliance_report(self, country: str) -> Dict:
        """Get compliance status report."""
        requirements = await self.get_compliance_requirements(country)

        return {
            "country": country,
            "compliance": {
                "gdpr": requirements.gdpr_compliant,
                "ccpa": requirements.ccpa_compliant,
                "lgpd": requirements.lgpd_compliant,
                "pipl": requirements.pipl_compliant,
            },
            "requirements": {
                "consent_required": requirements.consent_required,
                "data_localization_required": requirements.data_localization_required,
                "age_verification": requirements.age_verification_required,
                "minimum_age": requirements.minimum_age
            },
            "actions": {
                "record_consent": requirements.consent_required,
                "export_data": True,
                "delete_data": True,
                "opt_out": requirements.ccpa_compliant
            }
        }
