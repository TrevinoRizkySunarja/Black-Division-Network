from blackdivision.departments.customer.predictor import coverage, detect_flags


def test_flags_detect_refund_in_dutch():
    assert "refund" in detect_flags("Ik wil mijn geld terug")


def test_flags_cover_each_category():
    assert "complaint" in detect_flags("Ik heb een klacht over de reparatie")
    assert "personal_data" in detect_flags("Mijn IBAN is NL00BANK0123456789")
    assert "legal" in detect_flags("Ik schakel een advocaat in")
    assert "angry" in detect_flags("Dit is echt belachelijk!!!")
    assert "asks_for_human" in detect_flags("Kan ik een medewerker spreken?")
    assert detect_flags("Wanneer zijn jullie open?") == []


def test_coverage_uses_prefix_matching():
    assert coverage(["open"], ["openingstijden"]) == 1.0
    assert coverage(["auto", "wassen"], ["fiets", "band"]) == 0.0
    assert coverage([], ["x"]) == 0.0


async def test_confidence_zero_without_hits(team):
    score = await team.bus.request("test", "predictor", "score", {"message": "Kunnen jullie mijn auto wassen?"}, timeout=2)
    assert score["confidence"] == 0.0
    assert score["sources"] == []
    assert score["intent"] == "unknown"


async def test_score_for_known_question(team):
    score = await team.bus.request("test", "predictor", "score", {"message": "Wat kost binnenband plakken?"}, timeout=2)
    assert score["confidence"] >= 0.7
    assert score["intent"] == "pricing"
    assert score["sources"][0]["id"] == 2


def test_returning_a_product_is_its_own_flag_not_a_refund():
    assert detect_flags("Hoe kan ik mijn bestelling retourneren?") == ["returns"]
    assert "refund" in detect_flags("Ik wil retourneren en mijn geld terug")
