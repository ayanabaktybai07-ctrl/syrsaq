from datetime import datetime, timedelta, timezone
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models.models import (
    AIAnalysis,
    AdminAuditLog,
    CityArea,
    Feedback,
    GeographicalLayer,
    IncidentCategory,
    LightingReport,
    Notification,
    ReportCategory,
    ReportStatusHistory,
    ReportVerification,
    SafetyReport,
    User,
    UserProfile,
)

settings = get_settings()

# ============================================================
# Kyzylorda City Real Neighborhoods (44.8488, 65.4823 center)
# ============================================================
KYZYLORDA_AREAS = [
    {"slug": "ortalyq", "name_kk": "Орталық", "center_lat": 44.8488, "center_lng": 65.4823, "radius_m": 800, "description_kk": "Қызылорда қаласының орталық бөлігі"},
    {"slug": "aqmeshit", "name_kk": "Ақмешіт", "center_lat": 44.8265, "center_lng": 65.5125, "radius_m": 750, "description_kk": "Ақмешіт шағын ауданы"},
    {"slug": "merei", "name_kk": "Мерей", "center_lat": 44.8325, "center_lng": 65.5025, "radius_m": 650, "description_kk": "Мерей шағын ауданы"},
    {"slug": "shugyla", "name_kk": "Шұғыла", "center_lat": 44.8365, "center_lng": 65.5180, "radius_m": 700, "description_kk": "Шұғыла шағын ауданы"},
    {"slug": "saulet", "name_kk": "Сәулет", "center_lat": 44.8190, "center_lng": 65.5240, "radius_m": 700, "description_kk": "Сәулет шағын ауданы"},
    {"slug": "sol-jagalau", "name_kk": "Сол жағалау", "center_lat": 44.8220, "center_lng": 65.4650, "radius_m": 950, "description_kk": "Сырдария өзенінің сол жағалауы"},
    {"slug": "titov", "name_kk": "Титов", "center_lat": 44.8590, "center_lng": 65.4530, "radius_m": 800, "description_kk": "Титов ауданы"},
    {"slug": "gagarin", "name_kk": "Гагарин", "center_lat": 44.8620, "center_lng": 65.4750, "radius_m": 750, "description_kk": "Гагарин аумағы"},
    {"slug": "kbi", "name_kk": "КБИ", "center_lat": 44.8400, "center_lng": 65.5420, "radius_m": 800, "description_kk": "КБИ шағын ауданы"},
    {"slug": "tasboget", "name_kk": "Тасбөгет", "center_lat": 44.7890, "center_lng": 65.5410, "radius_m": 1000, "description_kk": "Тасбөгет кенті"},
    {"slug": "arai", "name_kk": "Арай", "center_lat": 44.8150, "center_lng": 65.4920, "radius_m": 750, "description_kk": "Арай шағын ауданы"},
]

# ============================================================
# 4 Geographical Map Layers
# ============================================================
LAYERS = [
    {
        "slug": "lighting",
        "name_kk": "Көше жарықтандыруы",
        "description_kk": "Көше шамдарының жағдайы, жарық жетіспейтін және дерегі белгісіз учаскелер",
        "color": "#C18A36",
        "icon": "bulb",
        "is_default_visible": True,
        "sort_order": 1,
    },
    {
        "slug": "incidents",
        "name_kk": "Оқиғалар картасы",
        "description_kk": "Модерациядан өткен және жалпыланған қауіпсіздік оқиғалары",
        "color": "#B94B4B",
        "icon": "shield-alert",
        "is_default_visible": True,
        "sort_order": 2,
    },
    {
        "slug": "road_safety",
        "name_kk": "Жол қауіпсіздігі",
        "description_kk": "Жаяу жүргіншілер өткелдері, жол қаупі және инфрақұрылым ақаулары",
        "color": "#D97736",
        "icon": "walk",
        "is_default_visible": True,
        "sort_order": 3,
    },
    {
        "slug": "public_safety",
        "name_kk": "Қоғамдық қауіпсіздік",
        "description_kk": "Қосымша назарды қажет ететін және қараусыз қалған қоғамдық аумақтар",
        "color": "#6B5B95",
        "icon": "eye",
        "is_default_visible": True,
        "sort_order": 4,
    },
]

# ============================================================
# Categories per Layer
# ============================================================
INCIDENT_CATEGORIES = [
    # Layer A — Street Lighting
    {
        "layer": "lighting",
        "slug": "lighting-not-working",
        "name_kk": "Көше шамдары жұмыс істемейді",
        "color": "#D4A017",
        "icon": "bulb-off",
        "is_sensitive": False,
        "default_recommendation_kk": "Түнгі уақытта жарықтандырылған негізгі даңғылдармен жүруді және жарық шағылыстыратын элементтерді пайдалануды ұсынамыз.",
    },
    {
        "layer": "lighting",
        "slug": "lighting-insufficient",
        "name_kk": "Жарықтандыру жеткіліксіз",
        "color": "#C18A36",
        "icon": "bulb-low",
        "is_sensitive": False,
        "default_recommendation_kk": "Кешкі уақытта қозғалыс кезінде мұқият болыңыз; көше жарығын күшейту жөнінде өтініш тіркелген.",
    },
    {
        "layer": "lighting",
        "slug": "lighting-working",
        "name_kk": "Жарықтандыру жұмыс істейді (расталған)",
        "color": "#37846A",
        "icon": "bulb-on",
        "is_sensitive": False,
        "default_recommendation_kk": "Бұл учаскеде көше жарықтандыруы қалыпты жұмыс істейтіні расталған.",
    },
    {
        "layer": "lighting",
        "slug": "lighting-unknown",
        "name_kk": "Жарықтандыру туралы дерек жоқ",
        "color": "#64748B",
        "icon": "help-circle",
        "is_sensitive": False,
        "default_recommendation_kk": "Бұл аумақ бойынша жарықтандыру дерегі әлі жиналмаған. Деректің болмауы аумақтың қауіпті екенін білдірмейді.",
    },
    # Layer B — Crime & Incident Reports (aggregated where sensitive)
    {
        "layer": "incidents",
        "slug": "theft",
        "name_kk": "Ұрлық туралы хабарламалар",
        "color": "#B94B4B",
        "icon": "shield-alert",
        "is_sensitive": True,
        "default_recommendation_kk": "Жеке заттар мен көліктерді қараусыз қалдырмаңыз. Құқық бұзушылық байқасаңыз 102-ге хабарласыңыз.",
    },
    {
        "layer": "incidents",
        "slug": "fraud",
        "name_kk": "Алаяқтық",
        "color": "#B94B4B",
        "icon": "alert-triangle",
        "is_sensitive": True,
        "default_recommendation_kk": "Күмәнді қоңыраулар мен сілтемелерді AI талдаушы арқылы тексеріңіз, SMS-кодтарды ешкімге бермеңіз.",
    },
    {
        "layer": "incidents",
        "slug": "public-order",
        "name_kk": "Қоғамдық тәртіп бұзушылық",
        "color": "#B94B4B",
        "icon": "megaphone",
        "is_sensitive": True,
        "default_recommendation_kk": "Қоғамдық тәртіп бұзушылық жағдайында 102 нөміріне хабарласыңыз.",
    },
    {
        "layer": "incidents",
        "slug": "suspicious-incident",
        "name_kk": "Күдікті жағдайлар",
        "color": "#B94B4B",
        "icon": "alert-circle",
        "is_sensitive": True,
        "default_recommendation_kk": "Қауіпсіз қашықтықты сақтап, күмәнді жағдай туралы полицияға хабарлаңыз.",
    },
    {
        "layer": "incidents",
        "slug": "traffic-accident",
        "name_kk": "Жол-көлік оқиғалары",
        "color": "#D97736",
        "icon": "car",
        "is_sensitive": False,
        "default_recommendation_kk": "Бұл қиылыста жылдамдық режимін сақтап, жаяу жүргіншілерге жол беріңіз.",
    },
    {
        "layer": "incidents",
        "slug": "other-incident",
        "name_kk": "Басқа қауіпсіздік мәселелері",
        "color": "#64748B",
        "icon": "info",
        "is_sensitive": False,
        "default_recommendation_kk": "Аймақтағы жаңартуларды қадағалап, сақтық шараларын сақтаңыз.",
    },
    # Layer C — Road Safety
    {
        "layer": "road_safety",
        "slug": "dangerous-crossing",
        "name_kk": "Қауіпті жаяу жүргіншілер өткелі",
        "color": "#D97736",
        "icon": "walk",
        "is_sensitive": False,
        "default_recommendation_kk": "Жолдан өтерде екі бағытты мұқият қарап, көліктердің толық тоқтағанына көз жеткізіңіз.",
    },
    {
        "layer": "road_safety",
        "slug": "poorly-lit-crossing",
        "name_kk": "Нашар жарықтандырылған өткел",
        "color": "#C18A36",
        "icon": "flashlight",
        "is_sensitive": False,
        "default_recommendation_kk": "Түнгі уақытта бұл өткелде жарық шағылыстыратын элемент тағып өтіңіз.",
    },
    {
        "layer": "road_safety",
        "slug": "accident-prone",
        "name_kk": "Апат жиі болатын учаске",
        "color": "#D97736",
        "icon": "alert-octagon",
        "is_sensitive": False,
        "default_recommendation_kk": "Жүргізушілерге арақашықтық пен жылдамдық шектеуін қатаң сақтау ұсынылады.",
    },
    {
        "layer": "road_safety",
        "slug": "damaged-sidewalk",
        "name_kk": "Зақымданған жаяу жүргіншілер инфрақұрылымы",
        "color": "#D97736",
        "icon": "construct",
        "is_sensitive": False,
        "default_recommendation_kk": "Тротуар мен арық жиектерінде абай болыңыз, балама жолды таңдаңыз.",
    },
    {
        "layer": "road_safety",
        "slug": "road-hazard",
        "name_kk": "Жолдағы қауіпті жағдай",
        "color": "#D97736",
        "icon": "warning",
        "is_sensitive": False,
        "default_recommendation_kk": "Жол учаскесіндегі кедергіні ескеріп, жылдамдықты азайтыңыз.",
    },
    # Layer D — Public Safety
    {
        "layer": "public_safety",
        "slug": "suspicious-place",
        "name_kk": "Күдікті қоғамдық орын",
        "color": "#6B5B95",
        "icon": "eye",
        "is_sensitive": False,
        "default_recommendation_kk": "Кешкі уақытта бұл аумақтан жалғыз өтпеген жөн.",
    },
    {
        "layer": "public_safety",
        "slug": "abandoned-space",
        "name_kk": "Қараусыз немесе нашар күтілген аумақ",
        "color": "#6B5B95",
        "icon": "business",
        "is_sensitive": False,
        "default_recommendation_kk": "Балалардың қараусыз нысандар маңында ойнауына жол бермеңіз.",
    },
    {
        "layer": "public_safety",
        "slug": "attention-needed",
        "name_kk": "Қосымша назарды қажет ететін орын",
        "color": "#6B5B95",
        "icon": "flag",
        "is_sensitive": False,
        "default_recommendation_kk": "Қоғамдық орында сақтық сақтап, қажет болса 102 қызметіне хабарласыңыз.",
    },
    {
        "layer": "public_safety",
        "slug": "other-public-safety",
        "name_kk": "Өзге қоғамдық қауіпсіздік мәселесі",
        "color": "#6B5B95",
        "icon": "information-circle",
        "is_sensitive": False,
        "default_recommendation_kk": "Ақпаратты назарда ұстаңыз және өзгеріс байқасаңыз хабарлаңыз.",
    },
]

# ============================================================
# Realistic Kyzylorda Demo Safety Reports (Clearly marked is_demo=True)
# ============================================================
KYZYLORDA_DEMO_REPORTS = [
    {
        "tracking_code": "QZ-DEMO01",
        "category_slug": "lighting-not-working",
        "area_slug": "aqmeshit",
        "title": "Ақмешіт шағын ауданындағы ішкі жол шамдары жанбайды",
        "description": "Көше шамдары бірнеше күннен бері жұмыс істемейді. Кешкі сағат 19:00-ден кейін жаяу жүргіншілер жолы қараңғы болады.",
        "approx_location": "Ақмешіт ш/а, ішкі жаяу жүргіншілер жолы",
        "lat": 44.8274,
        "lng": 65.5136,
        "status": "Расталды",
        "verification_status": "Расталды",
        "data_source": "Расталған азаматтық хабарлама",
        "lighting_status": "not_working",
        "affected_poles": 6,
        "days_ago": 2,
    },
    {
        "tracking_code": "QZ-DEMO02",
        "category_slug": "lighting-insufficient",
        "area_slug": "titov",
        "title": "Титов ауданындағы аялдама маңында жарық жеткіліксіз",
        "description": "Бұл көшеде түнде жарық өте әлсіз, тек бір бағана ғана жанып тұр.",
        "approx_location": "Титов ауданы, қоғамдық көлік аялдамасы маңы",
        "lat": 44.8582,
        "lng": 65.4558,
        "status": "Расталды",
        "verification_status": "Расталды",
        "data_source": "Расталған азаматтық хабарлама",
        "lighting_status": "insufficient",
        "affected_poles": 4,
        "days_ago": 3,
    },
    {
        "tracking_code": "QZ-DEMO03",
        "category_slug": "lighting-working",
        "area_slug": "ortalyq",
        "title": "Жібек жолы даңғылы бойында жарықтандыру қалыпты жұмыс істейді",
        "description": "Тексеру нәтижесі бойынша орталық бөліктегі көше шамдары толық жұмыс істеп тұр.",
        "approx_location": "Жібек жолы даңғылы, Орталық",
        "lat": 44.8495,
        "lng": 65.4835,
        "status": "Шешілді",
        "verification_status": "Расталды",
        "data_source": "Расталған азаматтық хабарлама",
        "lighting_status": "working",
        "affected_poles": 0,
        "days_ago": 1,
    },
    {
        "tracking_code": "QZ-DEMO04",
        "category_slug": "lighting-unknown",
        "area_slug": "sol-jagalau",
        "title": "Сол жағалаудағы жаңа учаскенің жарықтандыру дерегі нақтылануда",
        "description": "Жаңа салынған жаяу жүргіншілер жолы бойынша түнгі жарықтандыру туралы дерек әлі тіркелмеген.",
        "approx_location": "Сол жағалау, жаңа тұрғын алабы маңы",
        "lat": 44.8208,
        "lng": 65.4675,
        "status": "Тексерілуде",
        "verification_status": "Тексерілуде",
        "data_source": "Белгісіз ақпарат",
        "lighting_status": "unknown",
        "affected_poles": None,
        "days_ago": 1,
    },
    {
        "tracking_code": "QZ-DEMO05",
        "category_slug": "poorly-lit-crossing",
        "area_slug": "merei",
        "title": "Мерей шағын ауданындағы жаяу жүргіншілер өткелі нашар көрінеді",
        "description": "Бұл жерде жаяу жүргіншілер өткелі кешкі уақытта нашар көрінеді, жол белгісі өшіп барады.",
        "approx_location": "Мерей ш/а, жаяу жүргіншілер өткелі",
        "lat": 44.8331,
        "lng": 65.5012,
        "status": "Расталды",
        "verification_status": "Расталды",
        "data_source": "Расталған азаматтық хабарлама",
        "days_ago": 2,
    },
    {
        "tracking_code": "QZ-DEMO06",
        "category_slug": "dangerous-crossing",
        "area_slug": "ortalyq",
        "title": "Қорқыт ата көшесі қиылысындағы өткелде бағдаршам уақыты қысқа",
        "description": "Жаяу жүргіншілерге арналған жасыл сигнал уақыты тым қысқа, оқушылар өтіп үлгермей жатады.",
        "approx_location": "Қорқыт ата көшесі, Орталық",
        "lat": 44.8462,
        "lng": 65.4871,
        "status": "Расталды",
        "verification_status": "Расталды",
        "data_source": "Расталған азаматтық хабарлама",
        "days_ago": 4,
    },
    {
        "tracking_code": "QZ-DEMO07",
        "category_slug": "traffic-accident",
        "area_slug": "shugyla",
        "title": "Шұғыла шағын ауданы маңында жол-көлік оқиғасы тіркелді",
        "description": "Осы аумақта жол-көлік оқиғасы туралы хабарланды. Қиылыста көріну бұрышы шектеулі.",
        "approx_location": "Шұғыла ш/а, басты қиылыс",
        "lat": 44.8371,
        "lng": 65.5169,
        "status": "Расталды",
        "verification_status": "Расталды",
        "data_source": "Расталған азаматтық хабарлама",
        "days_ago": 1,
    },
    {
        "tracking_code": "QZ-DEMO08",
        "category_slug": "fraud",
        "area_slug": "ortalyq",
        "title": "Жалпыланған ескерту: сауда аумағында QR-алаяқтық әрекеті",
        "description": "Қоғамдық орындарда жалған төлем QR-кодтары туралы азаматтық хабарламалар келіп түсті. Дерек жалпыланған аумақ түрінде көрсетіледі.",
        "approx_location": "Орталық аумағы (жалпыланған)",
        "lat": 44.8512,
        "lng": 65.4801,
        "status": "Расталды",
        "verification_status": "Расталды",
        "data_source": "Расталған азаматтық хабарлама",
        "days_ago": 0,
    },
    {
        "tracking_code": "QZ-DEMO09",
        "category_slug": "abandoned-space",
        "area_slug": "kbi",
        "title": "КБИ ауданындағы қоршалмаған ескі құрылыс аумағы",
        "description": "Қараусыз қалған нысанның қоршауы бұзылған, кешкі уақытта қауіп төндіреді.",
        "approx_location": "КБИ ш/а, шығыс бөлігі",
        "lat": 44.8414,
        "lng": 65.5408,
        "status": "Тексерілуде",
        "verification_status": "Тексерілуде",
        "data_source": "Тексерілмеген хабарлама",
        "days_ago": 0,
    },
    {
        "tracking_code": "QZ-DEMO10",
        "category_slug": "damaged-sidewalk",
        "area_slug": "aqmeshit",
        "title": "Ақмешіт ш/а бойында жаяу жүргіншілер жолы зақымданған",
        "description": "Арық үстіндегі бетон жабынды жылжып кеткен, түнде байқау қиын.",
        "approx_location": "Ақмешіт ш/а, жаяу жүргіншілер жолы",
        "lat": 44.8251,
        "lng": 65.5108,
        "status": "Расталды",
        "verification_status": "Расталды",
        "data_source": "Расталған азаматтық хабарлама",
        "days_ago": 3,
    },
    {
        "tracking_code": "QZ-DEMO11",
        "category_slug": "attention-needed",
        "area_slug": "tasboget",
        "title": "Тасбөгет кентіндегі саябақ маңында қосымша бақылау қажет",
        "description": "Кешкі уақытта қоғамдық аумақта бейнебақылау мен жарықтандыруды күшейту ұсынылады.",
        "approx_location": "Тасбөгет кенті, орталық саябақ маңы",
        "lat": 44.7905,
        "lng": 65.5395,
        "status": "Жаңа",
        "verification_status": "Тексерілуде",
        "data_source": "Тексерілмеген хабарлама",
        "days_ago": 0,
    },
]

LEGACY_CATEGORIES = [
    {"slug": "fraud", "name_kk": "Алаяқтық", "icon": "shield-alert", "color": "#B94B4B", "description_kk": "Қаржылық және телефон алаяқтығы"},
    {"slug": "suspicious", "name_kk": "Күмәнді әрекеттер", "icon": "eye", "color": "#C18A36", "description_kk": "Қоғамдық орындардағы күмәнді жағдайлар"},
    {"slug": "public-safety", "name_kk": "Қоғамдық қауіпсіздік", "icon": "alert-triangle", "color": "#6B5B95", "description_kk": "Жарықтандыру және қоғамдық аумақ қауіпсіздігі"},
    {"slug": "road-safety", "name_kk": "Жол қауіпсіздігі", "icon": "car", "color": "#D97736", "description_kk": "Жол-көлік және өткел қауіпсіздігі"},
    {"slug": "cyber-fraud", "name_kk": "Интернет алаяқтығы", "icon": "globe", "color": "#167C80", "description_kk": "SMS және WhatsApp алаяқтығы"},
    {"slug": "other", "name_kk": "Басқа", "icon": "info", "color": "#64748B", "description_kk": "Өзге қауіпсіздік мәселелері"},
]


def run_seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # 1. Seed Legacy Categories (for compatibility)
        for c in LEGACY_CATEGORIES:
            if not db.query(ReportCategory).filter(ReportCategory.slug == c["slug"]).first():
                db.add(ReportCategory(**c))

        # 2. Seed Kyzylorda City Areas
        area_map = {}
        for a in KYZYLORDA_AREAS:
            existing = db.query(CityArea).filter(CityArea.slug == a["slug"]).first()
            if not existing:
                geom_val = f"SRID=4326;POINT({a['center_lng']} {a['center_lat']})" if settings.is_postgres else None
                existing = CityArea(**a, city="Қызылорда", geom=geom_val)
                db.add(existing)
                db.flush()
            area_map[a["slug"]] = existing

        # 3. Seed 4 Geographical Layers
        layer_map = {}
        for l in LAYERS:
            existing = db.query(GeographicalLayer).filter(GeographicalLayer.slug == l["slug"]).first()
            if not existing:
                existing = GeographicalLayer(**l)
                db.add(existing)
                db.flush()
            layer_map[l["slug"]] = existing

        # 4. Seed Incident Categories per Layer
        cat_map = {}
        for ic in INCIDENT_CATEGORIES:
            existing = db.query(IncidentCategory).filter(IncidentCategory.slug == ic["slug"]).first()
            if not existing:
                existing = IncidentCategory(
                    layer_id=layer_map[ic["layer"]].id,
                    slug=ic["slug"],
                    name_kk=ic["name_kk"],
                    color=ic["color"],
                    icon=ic["icon"],
                    is_sensitive=ic["is_sensitive"],
                    default_recommendation_kk=ic["default_recommendation_kk"],
                )
                db.add(existing)
                db.flush()
            cat_map[ic["slug"]] = existing

        # 5. Seed Admin & Demo User (Kyzylorda residents)
        admin = db.query(User).filter(User.email == "admin@zanmentartip.kz").first()
        if not admin:
            admin = User(
                email="admin@zanmentartip.kz",
                password_hash=hash_password("AdminSafe2026!"),
                role="ADMIN",
                is_active=True,
            )
            db.add(admin)
            db.flush()
            db.add(UserProfile(user_id=admin.id, full_name="Қызылорда Мониторинг Әкімшісі", city="Қызылорда", ai_consent_given=True))
        elif admin.profile:
            admin.profile.city = "Қызылорда"

        demo_user = db.query(User).filter(User.email == "aidos@example.kz").first()
        if not demo_user:
            demo_user = User(
                email="aidos@example.kz",
                password_hash=hash_password("UserSafe2026!"),
                role="USER",
                is_active=True,
            )
            db.add(demo_user)
            db.flush()
            db.add(
                UserProfile(
                    user_id=demo_user.id,
                    full_name="Айдос Серікұлы",
                    phone="+7 701 555 0102",
                    city="Қызылорда",
                    ai_consent_given=True,
                    save_ai_history=True,
                )
            )
        elif demo_user.profile:
            demo_user.profile.city = "Қызылорда"

        # 6. Seed Kyzylorda Demo Safety Reports
        now = datetime.now(timezone.utc)
        for item in KYZYLORDA_DEMO_REPORTS:
            if db.query(SafetyReport).filter(SafetyReport.tracking_code == item["tracking_code"]).first():
                continue
            cat = cat_map[item["category_slug"]]
            area = area_map[item["area_slug"]]
            created = now - timedelta(days=item["days_ago"])
            geom_val = f"SRID=4326;POINT({item['lng']} {item['lat']})" if settings.is_postgres else None

            sr = SafetyReport(
                tracking_code=item["tracking_code"],
                user_id=demo_user.id,
                layer_id=cat.layer_id,
                category_id=cat.id,
                area_id=area.id,
                title=item["title"],
                description=item["description"],
                approx_location=item["approx_location"],
                latitude=item["lat"],
                longitude=item["lng"],
                geom=geom_val,
                is_aggregated_area=cat.is_sensitive,
                area_radius_m=300 if cat.is_sensitive else 120,
                status=item["status"],
                verification_status=item["verification_status"],
                data_source=item["data_source"],
                recommendation_kk=cat.default_recommendation_kk,
                incident_datetime=created,
                is_anonymous=False,
                is_demo=True,
                created_at=created,
                updated_at=created,
            )
            db.add(sr)
            db.flush()

            if "lighting_status" in item:
                db.add(
                    LightingReport(
                        safety_report_id=sr.id,
                        lighting_status=item["lighting_status"],
                        street_segment=item["approx_location"],
                        affected_poles=item.get("affected_poles"),
                        reported_at_night=True,
                        updated_at=created,
                    )
                )

            db.add(
                ReportVerification(
                    safety_report_id=sr.id,
                    verified_by_id=admin.id if item["verification_status"] == "Расталды" else None,
                    previous_verification="Тексерілуде",
                    new_verification=item["verification_status"],
                    data_source=item["data_source"],
                    notes="Қызылорда қауіпсіздік картасының демонстрациялық жазбасы.",
                    created_at=created,
                )
            )
            db.add(
                ReportStatusHistory(
                    safety_report_id=sr.id,
                    changed_by_id=admin.id,
                    previous_status="Жаңа",
                    new_status=item["status"],
                    previous_verification="Тексерілуде",
                    new_verification=item["verification_status"],
                    note="Қызылорда демонстрациялық дерегі.",
                    created_at=created,
                )
            )

        # 7. Seed Sample AI Analyses, Feedback, Notifications, Audit Logs if empty
        if db.query(AIAnalysis).count() == 0:
            db.add_all(
                [
                    AIAnalysis(
                        user_id=demo_user.id,
                        source_type="sms",
                        input_preview="Сіздің картаңыз бұғатталды! 1414 кодын айтыңыз...",
                        risk_score=85,
                        risk_level="Өте жоғары қауіп",
                        indicators=["Құпиясөз, PIN немесе SMS-код сұрау", "Шұғыл әрекет етуге асықтыру немесе қорқыту"],
                        explanation_kk="Алаяқтық белгілері өте жоғары.",
                        recommendations_kk="Кодты ешкімге бермеңіз.",
                        next_steps_kk=["Банктің ресми нөміріне өзіңіз хабарласыңыз."],
                        is_preliminary=True,
                        provider="fallback",
                        saved_by_user=True,
                    ),
                    AIAnalysis(
                        user_id=None,
                        source_type="whatsapp",
                        risk_score=55,
                        risk_level="Жоғары қауіп",
                        indicators=["Күмәнді сілтеме немесе фишингтік домен"],
                        explanation_kk="Күмәнді сілтеме анықталды.",
                        recommendations_kk="Сілтемені ашпаңыз.",
                        next_steps_kk=["Сілтемені өшіріңіз."],
                        is_preliminary=True,
                        provider="fallback",
                        saved_by_user=False,
                    ),
                    AIAnalysis(
                        user_id=None,
                        source_type="sms",
                        risk_score=10,
                        risk_level="Төмен қауіп",
                        indicators=[],
                        explanation_kk="Айқын қауіп белгілері табылмады.",
                        recommendations_kk="Сақтық шараларын сақтаңыз.",
                        next_steps_kk=["Ресми арнадан растаңыз."],
                        is_preliminary=True,
                        provider="fallback",
                        saved_by_user=False,
                    ),
                ]
            )

        if db.query(Feedback).count() == 0:
            db.add(
                Feedback(
                    user_id=demo_user.id,
                    category="Ұсыныс",
                    message="Қызылорда қаласының түнгі жарықтандыру картасы өте қажетті және түсінікті жасалған.",
                    rating=5,
                    status="Жаңа",
                )
            )

        if db.query(Notification).count() == 0:
            db.add(
                Notification(
                    user_id=demo_user.id,
                    target_role="USER",
                    title_kk="Қызылорда қауіпсіздік картасы іске қосылды",
                    body_kk="Қала бойынша жарықтандыру, жол қауіпсіздігі және қоғамдық орындарды бақылай аласыз.",
                    notification_type="welcome",
                )
            )
            db.add(
                Notification(
                    user_id=None,
                    target_role="ADMIN",
                    title_kk="Қызылорда мониторингі: тексеруді қажет ететін өтініштер",
                    body_kk="КБИ және Тасбөгет аумақтары бойынша жаңа өтініштер модерация кезегінде.",
                    notification_type="kyzylorda_report",
                )
            )

        if db.query(AdminAuditLog).count() == 0:
            db.add(
                AdminAuditLog(
                    admin_id=admin.id,
                    action_type="KYZYLORDA_SEED",
                    target_type="system",
                    target_id=0,
                    previous_status=None,
                    new_status="INITIALIZED",
                    details="Қызылорда қаласының қауіпсіздік картасы деректері инициализацияланды.",
                )
            )

        db.commit()
        print("Kyzylorda seed completed successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    run_seed()
