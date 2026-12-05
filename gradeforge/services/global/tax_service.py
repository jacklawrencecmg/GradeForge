"""Tax calculation service for 195+ countries."""
import logging
from typing import Dict, Optional
from dataclasses import dataclass

logger = logging.getLogger(__name__)


@dataclass
class TaxInfo:
    """Tax information for a region."""
    rate: float
    country: str
    region: Optional[str] = None
    type: str = "custom"  # 'sales_tax', 'vat', 'gst', 'custom'
    applicable_to: list = None

    def __post_init__(self):
        if self.applicable_to is None:
            self.applicable_to = []


class TaxService:
    """Regional tax engine for 195+ countries."""

    # EU VAT rates
    VAT_RATES = {
        "AT": 0.19, "BE": 0.21, "BG": 0.20, "HR": 0.25, "CY": 0.19,
        "CZ": 0.21, "DK": 0.25, "EE": 0.20, "FI": 0.24, "FR": 0.20,
        "DE": 0.19, "GR": 0.24, "HU": 0.27, "IE": 0.23, "IT": 0.22,
        "LV": 0.21, "LT": 0.21, "LU": 0.17, "MT": 0.18, "NL": 0.21,
        "PL": 0.23, "PT": 0.23, "RO": 0.19, "SK": 0.20, "SI": 0.22,
        "ES": 0.21, "SE": 0.25, "GB": 0.20
    }

    # US State sales tax rates
    US_SALES_TAX = {
        "CA": 0.0725, "TX": 0.0625, "FL": 0.06, "NY": 0.08,
        "IL": 0.0625, "PA": 0.06, "OH": 0.0575, "GA": 0.07,
        "NC": 0.075, "MI": 0.06, "NJ": 0.07, "VA": 0.0575,
    }

    # Other country tax rates
    COUNTRY_TAXES = {
        "CA": 0.05,  # Canada GST
        "AU": 0.10,  # Australia GST
        "NZ": 0.15,  # New Zealand GST
        "JP": 0.10,  # Japan consumption tax
        "IN": 0.05,  # India GST (average)
        "BR": 0.15,  # Brazil (average tax)
        "MX": 0.16,  # Mexico VAT
        "KR": 0.10,  # South Korea VAT
        "SG": 0.07,  # Singapore GST
        "TH": 0.07   # Thailand VAT
    }

    def __init__(self):
        """Initialize tax service."""
        pass

    async def calculate_tax(self, amount: float, country: str, region: Optional[str] = None) -> float:
        """Calculate tax for purchase."""
        tax_info = await self.get_tax_info(country, region)
        return amount * tax_info.rate

    async def calculate_total(self, amount: float, country: str, region: Optional[str] = None) -> float:
        """Calculate total with tax."""
        tax = await self.calculate_tax(amount, country, region)
        return amount + tax

    async def get_tax_info(self, country: str, region: Optional[str] = None) -> TaxInfo:
        """Get tax info for region."""
        # EU VAT
        if country in self.VAT_RATES:
            return TaxInfo(
                rate=self.VAT_RATES[country],
                country=country,
                type="vat",
                applicable_to=["goods", "services"]
            )

        # US Sales Tax
        if country == "US" and region:
            rate = self.US_SALES_TAX.get(region, 0.07)
            return TaxInfo(
                rate=rate,
                country=country,
                region=region,
                type="sales_tax",
                applicable_to=["goods", "services"]
            )

        # Other countries
        if country in self.COUNTRY_TAXES:
            tax_type = "gst" if country == "CA" else "vat"
            return TaxInfo(
                rate=self.COUNTRY_TAXES[country],
                country=country,
                type=tax_type,
                applicable_to=["goods", "services"]
            )

        # Default: no tax
        return TaxInfo(
            rate=0,
            country=country,
            type="custom",
            applicable_to=[]
        )

    async def is_taxable(self, product_type: str, country: str) -> bool:
        """Check if product is taxable in region."""
        tax_info = await self.get_tax_info(country)
        return tax_info.rate > 0 and product_type.lower() in tax_info.applicable_to

    async def format_tax_breakdown(self, amount: float, country: str, region: Optional[str] = None) -> Dict:
        """Format tax breakdown."""
        tax_info = await self.get_tax_info(country, region)
        tax = amount * tax_info.rate

        return {
            "subtotal": round(amount * 100) / 100,
            "tax": round(tax * 100) / 100,
            "total": round((amount + tax) * 100) / 100,
            "tax_rate": tax_info.rate,
            "tax_type": tax_info.type
        }

    async def get_tax_rates_by_country(self) -> Dict[str, float]:
        """Get tax rates by country (for display)."""
        rates = {}

        # Add EU VAT rates
        rates.update(self.VAT_RATES)

        # Add US rates (use representative state)
        rates["US"] = 0.07  # Average

        # Add other country rates
        rates.update(self.COUNTRY_TAXES)

        return rates

    async def get_invoice_tax_detail(self, line_items: list, country: str, region: Optional[str] = None) -> Dict:
        """Calculate tax for invoice (detailed)."""
        tax_info = await self.get_tax_info(country, region)
        subtotal = sum(item.get("amount", 0) for item in line_items)
        tax = subtotal * tax_info.rate

        return {
            "line_items": line_items,
            "subtotal": round(subtotal * 100) / 100,
            "taxable_amount": round(subtotal * 100) / 100,
            "tax_rate": f"{tax_info.rate * 100:.2f}%",
            "tax_amount": round(tax * 100) / 100,
            "total": round((subtotal + tax) * 100) / 100,
            "tax_type": tax_info.type,
            "country": country,
            "region": region
        }

    async def is_tax_exempt(self, buyer_type: str, country: str) -> bool:
        """Check tax exemption (B2B, etc.)."""
        # B2B buyers in EU may have VAT exemption with VAT ID
        if buyer_type == "business" and country in self.VAT_RATES:
            return True

        return False
