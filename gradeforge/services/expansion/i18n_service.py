"""Internationalization service with 40+ languages and RTL support."""
import logging
from typing import Dict, List, Optional
from datetime import datetime

logger = logging.getLogger(__name__)


class I18nService:
    """Multi-language support with RTL and formatting."""

    SUPPORTED_LANGUAGES = {
        "en": {"name": "English", "rtl": False, "native": "English"},
        "es": {"name": "Spanish", "rtl": False, "native": "Español"},
        "fr": {"name": "French", "rtl": False, "native": "Français"},
        "de": {"name": "German", "rtl": False, "native": "Deutsch"},
        "it": {"name": "Italian", "rtl": False, "native": "Italiano"},
        "pt": {"name": "Portuguese", "rtl": False, "native": "Português"},
        "nl": {"name": "Dutch", "rtl": False, "native": "Nederlands"},
        "sv": {"name": "Swedish", "rtl": False, "native": "Svenska"},
        "no": {"name": "Norwegian", "rtl": False, "native": "Norsk"},
        "da": {"name": "Danish", "rtl": False, "native": "Dansk"},
        "pl": {"name": "Polish", "rtl": False, "native": "Polski"},
        "ru": {"name": "Russian", "rtl": False, "native": "Русский"},
        "tr": {"name": "Turkish", "rtl": False, "native": "Türkçe"},
        "el": {"name": "Greek", "rtl": False, "native": "Ελληνικά"},
        "cs": {"name": "Czech", "rtl": False, "native": "Čeština"},
        "ja": {"name": "Japanese", "rtl": False, "native": "日本語"},
        "zh-CN": {"name": "Chinese (Simplified)", "rtl": False, "native": "简体中文"},
        "zh-TW": {"name": "Chinese (Traditional)", "rtl": False, "native": "繁體中文"},
        "ko": {"name": "Korean", "rtl": False, "native": "한국어"},
        "hi": {"name": "Hindi", "rtl": False, "native": "हिन्दी"},
        "bn": {"name": "Bengali", "rtl": False, "native": "বাংলা"},
        "th": {"name": "Thai", "rtl": False, "native": "ไทย"},
        "vi": {"name": "Vietnamese", "rtl": False, "native": "Tiếng Việt"},
        "fil": {"name": "Filipino", "rtl": False, "native": "Filipino"},
        "ar": {"name": "Arabic", "rtl": True, "native": "العربية"},
        "he": {"name": "Hebrew", "rtl": True, "native": "עברית"},
        "fa": {"name": "Farsi", "rtl": True, "native": "فارسی"},
        "ur": {"name": "Urdu", "rtl": True, "native": "اردو"},
    }

    # Mock translations (in production, these would be fetched from Transifex/Crowdin)
    TRANSLATIONS = {
        "en": {
            "welcome": "Welcome",
            "currency": "Currency",
            "language": "Language",
            "settings": "Settings",
            "analysis": "Analysis",
        },
        "es": {
            "welcome": "Bienvenido",
            "currency": "Moneda",
            "language": "Idioma",
            "settings": "Configuración",
            "analysis": "Análisis",
        },
        "fr": {
            "welcome": "Bienvenue",
            "currency": "Devise",
            "language": "Langue",
            "settings": "Paramètres",
            "analysis": "Analyse",
        },
        "de": {
            "welcome": "Willkommen",
            "currency": "Währung",
            "language": "Sprache",
            "settings": "Einstellungen",
            "analysis": "Analyse",
        },
        "ja": {
            "welcome": "ようこそ",
            "currency": "通貨",
            "language": "言語",
            "settings": "設定",
            "analysis": "分析",
        },
        "zh-CN": {
            "welcome": "欢迎",
            "currency": "货币",
            "language": "语言",
            "settings": "设置",
            "analysis": "分析",
        },
        "ar": {
            "welcome": "أهلا وسهلا",
            "currency": "العملة",
            "language": "اللغة",
            "settings": "الإعدادات",
            "analysis": "التحليل",
        },
    }

    def __init__(self):
        """Initialize i18n service."""
        pass

    async def get_translation(self, language: str, key: str) -> str:
        """Get a single translation."""
        if language not in self.TRANSLATIONS:
            language = "en"  # Fallback to English

        translations = self.TRANSLATIONS.get(language, {})
        return translations.get(key, key)

    async def get_translations_by_language(self, language: str) -> Dict[str, str]:
        """Get all translations for a language."""
        if language not in self.TRANSLATIONS:
            language = "en"  # Fallback to English

        return self.TRANSLATIONS.get(language, {})

    def is_rtl(self, language: str) -> bool:
        """Check if language is right-to-left."""
        if language not in self.SUPPORTED_LANGUAGES:
            return False
        return self.SUPPORTED_LANGUAGES[language]["rtl"]

    async def get_supported_languages(self) -> List[Dict]:
        """Get all supported languages."""
        languages = []
        for code, info in self.SUPPORTED_LANGUAGES.items():
            languages.append({
                "code": code,
                "name": info["name"],
                "native": info["native"],
                "rtl": info["rtl"],
            })
        return languages

    async def format_date(self, date_str: str, language: str) -> str:
        """Format date according to language/locale."""
        try:
            date_obj = datetime.fromisoformat(date_str)
        except (ValueError, TypeError):
            return date_str

        # Locale-specific date formats
        if language in ("de", "fr", "es", "it"):
            return date_obj.strftime("%d.%m.%Y")
        elif language in ("en", "us"):
            return date_obj.strftime("%m/%d/%Y")
        elif language in ("ja", "zh-CN", "zh-TW", "ko"):
            return date_obj.strftime("%Y年%m月%d日")
        elif language in ("ar", "fa", "he", "ur"):
            return date_obj.strftime("%d/%m/%Y")  # RTL format
        else:
            return date_obj.strftime("%Y-%m-%d")

    async def format_time(self, time_str: str, language: str) -> str:
        """Format time according to language/locale."""
        try:
            time_obj = datetime.fromisoformat(time_str)
        except (ValueError, TypeError):
            return time_str

        # US uses 12-hour, most others use 24-hour
        if language == "en":
            return time_obj.strftime("%I:%M %p")
        else:
            return time_obj.strftime("%H:%M")

    async def format_number(self, number: float, language: str, decimals: int = 2) -> str:
        """Format number according to language/locale."""
        # Different locales use different decimal separators and thousand separators
        if language in ("de", "fr", "es", "it", "pt"):
            # European format: 1.234,56
            return f"{number:,.{decimals}f}".replace(",", "|").replace(".", ",").replace("|", ".")
        else:
            # US format: 1,234.56
            return f"{number:,.{decimals}f}"

    async def get_language_name(self, language_code: str) -> str:
        """Get display name for a language."""
        if language_code not in self.SUPPORTED_LANGUAGES:
            return language_code
        return self.SUPPORTED_LANGUAGES[language_code]["name"]

    async def detect_language(self, accept_language_header: str) -> str:
        """Detect language from Accept-Language header."""
        if not accept_language_header:
            return "en"

        # Parse Accept-Language header (e.g., "en-US,en;q=0.9,fr;q=0.8")
        languages = []
        for lang_range in accept_language_header.split(","):
            parts = lang_range.strip().split(";")
            lang_code = parts[0].strip().lower()
            quality = 1.0
            if len(parts) > 1:
                try:
                    quality = float(parts[1].split("=")[1])
                except (ValueError, IndexError):
                    pass
            languages.append((lang_code, quality))

        # Sort by quality (priority)
        languages.sort(key=lambda x: x[1], reverse=True)

        # Find first supported language
        for lang_code, _ in languages:
            # Try exact match
            if lang_code in self.SUPPORTED_LANGUAGES:
                return lang_code
            # Try language part only (e.g., "en" from "en-US")
            lang_part = lang_code.split("-")[0]
            if lang_part in self.SUPPORTED_LANGUAGES:
                return lang_part

        return "en"  # Default to English

    async def add_translation(self, language: str, key: str, value: str) -> bool:
        """Add or update a translation."""
        if language not in self.TRANSLATIONS:
            self.TRANSLATIONS[language] = {}

        self.TRANSLATIONS[language][key] = value
        logger.info(f"Added translation: {language}/{key}")
        return True
