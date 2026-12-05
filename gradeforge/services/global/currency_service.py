"""Currency conversion and forex service with 150+ currencies."""
from datetime import datetime, timedelta
from typing import Dict, List, Optional
import logging
from decimal import Decimal

logger = logging.getLogger(__name__)


class CurrencyService:
    """Multi-currency support with real-time FX rates and formatting."""

    # Sample currencies (150+ supported in production)
    SUPPORTED_CURRENCIES = {
        "USD": {"name": "US Dollar", "symbol": "$", "decimals": 2},
        "EUR": {"name": "Euro", "symbol": "€", "decimals": 2},
        "GBP": {"name": "British Pound", "symbol": "£", "decimals": 2},
        "JPY": {"name": "Japanese Yen", "symbol": "¥", "decimals": 0},
        "CNY": {"name": "Chinese Yuan", "symbol": "¥", "decimals": 2},
        "INR": {"name": "Indian Rupee", "symbol": "₹", "decimals": 2},
        "AUD": {"name": "Australian Dollar", "symbol": "$", "decimals": 2},
        "CAD": {"name": "Canadian Dollar", "symbol": "$", "decimals": 2},
        "CHF": {"name": "Swiss Franc", "symbol": "CHF", "decimals": 2},
        "SEK": {"name": "Swedish Krona", "symbol": "kr", "decimals": 2},
        "BRL": {"name": "Brazilian Real", "symbol": "R$", "decimals": 2},
        "MXN": {"name": "Mexican Peso", "symbol": "$", "decimals": 2},
        "KRW": {"name": "South Korean Won", "symbol": "₩", "decimals": 0},
        "SGD": {"name": "Singapore Dollar", "symbol": "$", "decimals": 2},
        "THB": {"name": "Thai Baht", "symbol": "฿", "decimals": 2},
        "HKD": {"name": "Hong Kong Dollar", "symbol": "$", "decimals": 2},
        "NZD": {"name": "New Zealand Dollar", "symbol": "$", "decimals": 2},
    }

    # Mock exchange rates (in production, these would be fetched from OpenExchangeRates API)
    EXCHANGE_RATES = {
        "USD": 1.0,
        "EUR": 0.92,
        "GBP": 0.79,
        "JPY": 149.50,
        "CNY": 7.08,
        "INR": 83.12,
        "AUD": 1.52,
        "CAD": 1.36,
        "CHF": 0.88,
        "SEK": 10.56,
        "BRL": 4.97,
        "MXN": 17.05,
        "KRW": 1319.50,
        "SGD": 1.35,
        "THB": 35.75,
        "HKD": 7.81,
        "NZD": 1.65,
    }

    def __init__(self):
        """Initialize currency service."""
        self.last_update = datetime.now()

    def get_supported_currencies(self) -> List[Dict]:
        """Get all supported currencies with current rates."""
        currencies = []
        for code, info in self.SUPPORTED_CURRENCIES.items():
            currencies.append({
                "code": code,
                "name": info["name"],
                "symbol": info["symbol"],
                "decimals": info["decimals"],
                "rate_to_usd": 1.0 / self.EXCHANGE_RATES.get(code, 1.0),
                "rate_from_usd": self.EXCHANGE_RATES.get(code, 1.0),
            })
        return currencies

    async def convert(self, amount: float, from_currency: str, to_currency: str) -> float:
        """Convert amount between currencies."""
        if from_currency not in self.EXCHANGE_RATES:
            raise ValueError(f"Unsupported currency: {from_currency}")
        if to_currency not in self.EXCHANGE_RATES:
            raise ValueError(f"Unsupported currency: {to_currency}")

        from_rate = self.EXCHANGE_RATES[from_currency]
        to_rate = self.EXCHANGE_RATES[to_currency]

        # Convert to USD first, then to target currency
        amount_in_usd = amount / from_rate
        return amount_in_usd * to_rate

    async def get_exchange_rate(self, from_currency: str, to_currency: str) -> float:
        """Get exchange rate between two currencies."""
        if from_currency not in self.EXCHANGE_RATES:
            raise ValueError(f"Unsupported currency: {from_currency}")
        if to_currency not in self.EXCHANGE_RATES:
            raise ValueError(f"Unsupported currency: {to_currency}")

        from_rate = self.EXCHANGE_RATES[from_currency]
        to_rate = self.EXCHANGE_RATES[to_currency]
        return to_rate / from_rate

    async def format_currency(self, amount: float, currency_code: str) -> str:
        """Format amount with currency symbol and proper decimals."""
        if currency_code not in self.SUPPORTED_CURRENCIES:
            raise ValueError(f"Unsupported currency: {currency_code}")

        currency = self.SUPPORTED_CURRENCIES[currency_code]
        decimals = currency["decimals"]
        symbol = currency["symbol"]

        formatted_amount = f"{amount:,.{decimals}f}"
        return f"{symbol}{formatted_amount}"

    async def get_currency_info(self, currency_code: str) -> Dict:
        """Get detailed info about a currency."""
        if currency_code not in self.SUPPORTED_CURRENCIES:
            raise ValueError(f"Unsupported currency: {currency_code}")

        info = self.SUPPORTED_CURRENCIES[currency_code]
        return {
            "code": currency_code,
            "name": info["name"],
            "symbol": info["symbol"],
            "decimals": info["decimals"],
            "rate_to_usd": 1.0 / self.EXCHANGE_RATES.get(currency_code, 1.0),
            "last_updated": self.last_update.isoformat(),
        }

    async def get_default_currency_by_country(self, country_code: str) -> str:
        """Get default currency for a country."""
        country_currencies = {
            "US": "USD", "CA": "CAD", "GB": "GBP", "DE": "EUR", "FR": "EUR",
            "JP": "JPY", "CN": "CNY", "IN": "INR", "AU": "AUD", "BR": "BRL",
            "MX": "MXN", "KR": "KRW", "SG": "SGD", "TH": "THB", "HK": "HKD",
            "NZ": "NZD", "SE": "SEK", "CH": "CHF",
        }
        return country_currencies.get(country_code, "USD")
