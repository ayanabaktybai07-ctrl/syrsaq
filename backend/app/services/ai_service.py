import io
import json
import re
from typing import Any, Dict, List, Optional
import httpx
from PIL import Image

from app.core.config import get_settings

settings = get_settings()

DISCLAIMER_KK = (
    "Назар аударыңыз: Бұл жүйе — ақпараттық-кеңесші көмекші, ресми тергеу немесе құқық қорғау органы емес. "
    "Тәуекел бағамы тек ықтимал белгілерге негізделген алдын ала көрсеткіш болып табылады."
)

SUGGESTED_QUESTIONS_KK = [
    "Маған банктен хабарласты, не істеуім керек?",
    "Біреу SMS-код сұрап жатыр.",
    "WhatsApp арқылы күмәнді сілтеме келді.",
    "Телефон алаяқтарын қалай тануға болады?",
    "Бейтаныс адам ақша аударуды сұрап жатыр.",
]


class RuleBasedKazakhAnalyzer:
    """Kazakh & Russian rule-based fraud detector used when LLM API is unconfigured or user declines external AI."""

    RULES: List[Dict[str, Any]] = [
        {
            "name": "Күмәнді сілтеме немесе фишингтік домен",
            "weight": 25,
            "patterns": [
                r"https?://[^\s]+",
                r"bit\.ly|tinyurl\.com|cutt\.ly|clck\.ru|t\.me/",
                r"\.(xyz|top|club|online|site|click|icu|buzz)\b",
                r"kaspi-[a-z0-9]+|egov-[a-z0-9]+|halyk-[a-z0-9]+",
            ],
        },
        {
            "name": "Құпиясөз, PIN немесе SMS-код сұрау",
            "weight": 30,
            "patterns": [
                r"\b(sms|смс|код|otp|cvv|pin|пин|пароль|құпиясөз|растау коды)\b",
                r"кодты\s*(айтыңыз|жіберіңіз|беріңіз|енгізіңіз)",
                r"(назовите|сообщите|отправьте)\s*код",
                r"1414\s*код",
            ],
        },
        {
            "name": "Ақша аударуға немесе төлем жасауға итермелеу",
            "weight": 25,
            "patterns": [
                r"(ақша|қаражат|теңге|перевод|оплат|аудар|төле)",
                r"қауіпсіз\s*(шот|есепшот)|безопасн\w*\s*счет",
                r"несие\s*рәсімде|оформ\w*\s*кредит",
            ],
        },
        {
            "name": "Банк немесе мемлекеттік орган атынан хабарласу (имитация)",
            "weight": 20,
            "patterns": [
                r"\b(kaspi|каспи|halyk|халық|forte|jusan|береке|ұлттық банк|нацбанк|egov|егов|полиция|мвд|қазпошта|kazpost)\b",
                r"қауіпсіздік\s*қызметі|служба\s*безопасности",
            ],
        },
        {
            "name": "Шұғыл әрекет етуге асықтыру немесе қорқыту",
            "weight": 18,
            "patterns": [
                r"(тез|шұғыл|дереу|қазір|бүгін ғана|срочно|немедленно|заблокир|бұғатталады|штраф|айыппұл)",
                r"уақыт\s*шектеулі|время\s*ограничено",
            ],
        },
        {
            "name": "Күмәнді қаржылық уәделер (ұтыс, инвестиция, өтемақы)",
            "weight": 22,
            "patterns": [
                r"(ұтыс|лотерея|сыйлық|компенсация|өтемақы|жәрдемақы|дивиденд|инвестиция|крипто|тез табыс|легкий заработок)",
                r"гарантирован\w*\s*доход|кепілді\s*табыс",
            ],
        },
        {
            "name": "Белгісіз қосымша (APK) немесе қашықтан басқару бағдарламасын орнатуды сұрау",
            "weight": 28,
            "patterns": [
                r"\.apk\b|anydesk|teamviewer|rustdesk|қосымша\s*орнат|установите\s*приложение",
            ],
        },
        {
            "name": "Жеке деректерді сұрау (ЖСН/ИИН, карта нөмірі, төлқұжат)",
            "weight": 25,
            "patterns": [
                r"\b(жсн|иин|карта нөмірі|номер карты|жеке куәлік|удостоверение|cvc)\b",
            ],
        },
    ]

    @classmethod
    def analyze(cls, text: str, phone_number: Optional[str] = None, source_type: str = "sms") -> Dict[str, Any]:
        lowered = text.lower()
        score = 0
        indicators: List[str] = []

        for rule in cls.RULES:
            for pattern in rule["patterns"]:
                if re.search(pattern, lowered, flags=re.IGNORECASE):
                    indicators.append(rule["name"])
                    score += rule["weight"]
                    break

        if phone_number:
            cleaned = re.sub(r"[\s\-\(\)]", "", phone_number)
            if cleaned and not (cleaned.startswith("+77") or cleaned.startswith("87") or cleaned.startswith("77")):
                indicators.append("Қазақстандық емес немесе күмәнді нөмір форматы")
                score += 12

        score = min(100, score)

        if score >= 75:
            risk_level = "Өте жоғары қауіп"
        elif score >= 45:
            risk_level = "Жоғары қауіп"
        elif score >= 20:
            risk_level = "Орташа қауіп"
        else:
            risk_level = "Төмен қауіп"

        if not indicators:
            explanation_kk = (
                "Мәтінде айқын алаяқтық белгілері анықталмады. Дегенмен, бейтаныс жіберушілерге "
                "жеке деректер мен SMS-кодтарды ешқашан бермеңіз."
            )
            next_steps_kk = [
                "Жіберушінің нөмірін немесе аккаунтын ресми дереккөзден тексеріңіз.",
                "Күмән туындаса, сілтемелерге өтпеңіз және ресми қосымша арқылы растаңыз.",
            ]
            recommendations_kk = "Сақтық шараларын сақтаңыз және күмәнді жағдайда банк немесе 102/1414 арқылы хабарласыңыз."
        else:
            explanation_kk = (
                f"Бұл хабарламада алаяқтыққа тән {len(indicators)} белгі байқалады. "
                "Мұндай тәсілдер көбіне азаматтарды асықтырып, жеке деректерді немесе қаражатты иемдену мақсатында қолданылады."
            )
            next_steps_kk = [
                "Хабарламадағы сілтемелерді ашпаңыз және файлдарды жүктемеңіз.",
                "SMS-кодтарды (соның ішінде 1414), карта CVV кодын және құпиясөздерді ешкімге айтпаңыз.",
                "Ақпаратты банктің немесе мемлекеттік органның ресми қосымшасы / нөмірі арқылы тексеріңіз.",
                "Қажет болса, қосымшадағы «Қауіп туралы хабарлау» бөлімі арқылы өтініш қалдырыңыз.",
            ]
            recommendations_kk = (
                "Сілтемені ашпаңыз, SMS-кодтарды ешкімге бермеңіз және ақпаратты ресми арна арқылы тексеріңіз."
            )

        return {
            "risk_score": score,
            "risk_level": risk_level,
            "indicators": indicators,
            "explanation_kk": explanation_kk,
            "next_steps_kk": next_steps_kk,
            "recommendations_kk": recommendations_kk,
            "is_preliminary": True,
            "provider": "fallback",
            "disclaimer_kk": DISCLAIMER_KK,
        }

    @classmethod
    def chat_reply(cls, message: str) -> str:
        m = message.lower()
        if any(k in m for k in ["банк", "kaspi", "halyk", "шот", "счет", "кредит", "несие"]):
            return (
                "Егер сізге банк атынан хабарласса:\n\n"
                "1. Әңгімені бірден үзіңіз — нағыз банк қызметкері ешқашан SMS-код, PIN немесе CVV сұрамайды.\n"
                "2. «Қауіпсіз шотқа ақша аударыңыз» деген сөз — 100% алаяқтық белгісі.\n"
                "3. Өзіңіз банктің ресми қосымшасын ашып немесе карта сыртындағы ресми нөмірге қайта қоңырау шалыңыз.\n"
                "4. Егер деректеріңізді беріп қойсаңыз, дереу картаны бұғаттап, 102 нөміріне хабарласыңыз."
            )
        if any(k in m for k in ["код", "1414", "смс", "sms", "пароль", "құпиясөз"]):
            return (
                "SMS-код немесе 1414 кодын сұрау — ең көп таралған алаяқтық тәсілі:\n\n"
                "1. Ешкімге (тіпті полиция, банк немесе eGov атынан сөйлесе де) SMS-кодты айтпаңыз.\n"
                "2. 1414 коды арқылы алаяқтар сіздің атыңыздан несие рәсімдеуі немесе электронды қолтаңбаға қол жеткізуі мүмкін.\n"
                "3. Кодты жіберіп қойсаңыз, дереу eGov.kz / банктік қосымшада құпиясөзді өзгертіп, 102-ге хабарласыңыз."
            )
        if any(k in m for k in ["сілтеме", "ссылка", "whatsapp", "ватсап", "дауыс бер", "проголосуй"]):
            return (
                "WhatsApp немесе SMS арқылы күмәнді сілтеме келсе:\n\n"
                "1. Сілтемеге өтпеңіз — тіпті таныс адамыңыздан келсе де, оның аккаунты бұзылған болуы мүмкін.\n"
                "2. «Балалар конкурсына дауыс беріңіз» немесе «сыйлық ұтып алдыңыз» деген хабарламалар жиі фишинг болады.\n"
                "3. Танысыңызға басқа арна (қоңырау) арқылы хабарласып, растап алыңыз.\n"
                "4. Құрылғыңызға белгісіз .apk файл жүктелсе, оны орнатпай өшіріңіз."
            )
        if any(k in m for k in ["телефон", "қоңырау", "звонок", "тану", "распознать"]):
            return (
                "Телефон алаяқтарын танудың негізгі 5 белгісі:\n\n"
                "• Шұғыл шешім қабылдауға асықтыру және қорқыту.\n"
                "• SMS-код, карта деректері немесе ЖСН сұрау.\n"
                "• «Қауіпсіз шотқа» ақша аударуды талап ету.\n"
                "• AnyDesk / TeamViewer сияқты қашықтан басқару қосымшасын орнатуды сұрау.\n"
                "• WhatsApp арқылы «банк» немесе «полиция» формасында видео-қоңырау шалу.\n\n"
                "Есте сақтаңыз: Күмәндансаңыз, қоңырауды өшіріп, 102 немесе ресми call-орталыққа өзіңіз хабарласыңыз."
            )
        if any(k in m for k in ["ақша", "деньги", "аудар", "перевод", "бейтаныс"]):
            return (
                "Бейтаныс адам ақша аударуды сұраса:\n\n"
                "1. Алдын ала төлем немесе «комиссия» жіберуден бас тартыңыз.\n"
                "2. Егер «туысыңыз қиын жағдайға түсті» десе, міндетті түрде туысыңыздың өзіне тікелей қоңырау шалыңыз.\n"
                "3. Тексерілмеген тұлғаларға Kaspi/карта арқылы ақша аудармаңыз — аударылған қаражатты қайтару қиын.\n"
                "4. Қауіпті жағдай байқасаңыз, 102 нөміріне және қосымшамыздағы «Қауіп туралы хабарлау» бөліміне жазыңыз."
            )
        return (
            "Сәлеметсіз бе! Мен — «Заң мен тәртіп» AI қауіпсіздік көмекшісімін.\n\n"
            "Маған күмәнді SMS, WhatsApp хабарлама, телефон қоңырауы немесе қауіпсіздік жағдайы туралы сұрақ қоя аласыз. "
            "Ешқашан құпиясөздерді, SMS-кодтарды немесе банк картасының деректерін жібермеңіз.\n\n"
            "Шұғыл қауіп төнген жағдайда дереу **102** (Полиция) немесе **112** (ТЖМ) нөміріне қоңырау шалыңыз."
        )


class AIService:
    @staticmethod
    async def analyze_message(
        text: str,
        source_type: str = "sms",
        phone_number: Optional[str] = None,
        consent_external_ai: bool = False,
    ) -> Dict[str, Any]:
        # Require explicit consent and configured API key before calling external LLM
        if (
            consent_external_ai
            and settings.AI_PROVIDER == "openai"
            and settings.OPENAI_API_KEY
        ):
            try:
                system_prompt = (
                    "Сен Қазақстандағы «Заң мен тәртіп» қоғамдық қауіпсіздік қосымшасының AI талдаушысысың. "
                    "Берілген SMS/WhatsApp хабарламаны талдап, тек JSON форматта жауап бер:\n"
                    '{"risk_score": 0-100, "risk_level": "Төмен қауіп|Орташа қауіп|Жоғары қауіп|Өте жоғары қауіп", '
                    '"indicators": ["..."], "explanation_kk": "...", "next_steps_kk": ["..."], "recommendations_kk": "..."}. '
                    "Ешқашан сенімді 100% дәлел деп айтпа, қазақ тілінде түсінікті жаз."
                )
                async with httpx.AsyncClient(timeout=20.0) as client:
                    resp = await client.post(
                        f"{settings.LLM_BASE_URL.rstrip('/')}/chat/completions",
                        headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                        json={
                            "model": settings.OPENAI_MODEL,
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": f"Дереккөз: {source_type}\nНөмір: {phone_number or '-'}\nМәтін: {text}"},
                            ],
                            "response_format": {"type": "json_object"},
                            "temperature": 0.2,
                        },
                    )
                    resp.raise_for_status()
                    data = json.loads(resp.json()["choices"][0]["message"]["content"])
                    return {
                        "risk_score": int(max(0, min(100, data.get("risk_score", 50)))),
                        "risk_level": data.get("risk_level", "Орташа қауіп"),
                        "indicators": data.get("indicators", []),
                        "explanation_kk": data.get("explanation_kk", ""),
                        "next_steps_kk": data.get("next_steps_kk", []),
                        "recommendations_kk": data.get("recommendations_kk", ""),
                        "is_preliminary": False,
                        "provider": "openai",
                        "disclaimer_kk": DISCLAIMER_KK,
                    }
            except Exception:
                pass

        return RuleBasedKazakhAnalyzer.analyze(text=text, phone_number=phone_number, source_type=source_type)

    @staticmethod
    async def chat(message: str, history: List[Dict[str, str]], consent_external_ai: bool = False) -> Dict[str, Any]:
        if (
            consent_external_ai
            and settings.AI_PROVIDER == "openai"
            and settings.OPENAI_API_KEY
        ):
            try:
                system_prompt = (
                    "Сен «Қауіпсіздік AI көмекшісі» — Қазақстан азаматтарына арналған қоғамдық қауіпсіздік және "
                    "алаяқтықтан қорғану кеңесшісісің. Қазақ, орыс немесе аралас сұрақтарды түсін, бірақ әдепкі бойынша "
                    "тек қазақ тілінде, қысқа, нақты, қадамдық нұсқаумен жауап бер. Ешқашан құпиясөз, SMS-код, карта нөмірі сұрама."
                )
                msgs = [{"role": "system", "content": system_prompt}] + history[-8:] + [{"role": "user", "content": message}]
                async with httpx.AsyncClient(timeout=20.0) as client:
                    resp = await client.post(
                        f"{settings.LLM_BASE_URL.rstrip('/')}/chat/completions",
                        headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                        json={
                            "model": settings.OPENAI_MODEL,
                            "messages": msgs,
                            "temperature": 0.3,
                        },
                    )
                    resp.raise_for_status()
                    reply = resp.json()["choices"][0]["message"]["content"]
                    return {
                        "reply": reply,
                        "is_preliminary": False,
                        "provider": "openai",
                        "suggested_questions": SUGGESTED_QUESTIONS_KK,
                    }
            except Exception:
                pass

        return {
            "reply": RuleBasedKazakhAnalyzer.chat_reply(message),
            "is_preliminary": True,
            "provider": "fallback",
            "suggested_questions": SUGGESTED_QUESTIONS_KK,
        }

    @staticmethod
    def extract_text_from_image(image_bytes: bytes) -> tuple[str, bool]:
        """Returns (extracted_text, ocr_available)."""
        try:
            import pytesseract
            img = Image.open(io.BytesIO(image_bytes))
            text = pytesseract.image_to_string(img, lang="kaz+rus+eng").strip()
            if text:
                return text, True
        except Exception:
            pass
        return "", False
