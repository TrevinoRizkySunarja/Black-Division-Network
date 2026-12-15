from blackdivision.core.grounding import extract_facts, ungrounded


def test_dutch_number_formats_match():
    assert ungrounded("Dat kost € 45,-", ["Prijs: 45 euro"]) == []
    assert ungrounded("Dat kost 12,50", ["Binnenband plakken kost 12.50"]) == []
    assert ungrounded("Dat kost 45,00 euro", ["45 euro"]) == []
    assert ungrounded("Dat is €45", ["Kleine beurt kost 45 euro."]) == []


def test_unknown_amount_is_flagged():
    assert ungrounded("Dat kost 60 euro", ["45 euro"]) == ["60"]


def test_times_and_percentages():
    assert ungrounded("Open tot 18:00", ["van 09:00 tot 18:00"]) == []
    assert ungrounded("Open tot 19:00", ["van 09:00 tot 18:00"]) == ["19:00"]
    assert ungrounded("10% korting", ["geen korting"]) == ["10%"]


def test_text_without_numbers_is_grounded():
    assert ungrounded("Je kunt langskomen zonder afspraak.", []) == []


def test_extract_facts_normalises():
    assert extract_facts("€ 12,50 en 3 maanden om 09:00, 5%") == {"12.5", "3", "09:00", "5%"}
