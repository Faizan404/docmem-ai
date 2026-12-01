"""The eval normalisers decide what counts as correct, so they are tested too."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

from evals.metrics import norm_dose, norm_duration, norm_frequency, norm_strength, same_drug  # noqa: E402


def test_frequency_synonyms():
    assert norm_frequency("TDS") == norm_frequency("three times a day") == norm_frequency("TID") == "TDS"
    assert norm_frequency("BD") == norm_frequency("twice daily") == "BD"
    assert norm_frequency("OD (night)") == norm_frequency("HS") == norm_frequency("at bedtime") == "HS"
    assert norm_frequency("OD (morning)") == norm_frequency("once daily") == "OD"
    assert norm_frequency("as needed") == "PRN"


def test_dose_units():
    assert norm_dose("2 tablets") == norm_dose("2 tab") == norm_dose("do goli") == (2.0, "tablet")
    assert norm_dose("5 ml") == norm_dose("1 teaspoon") == (5.0, "ml")
    assert norm_dose("1 capsule") == (1.0, "capsule")


def test_duration_units():
    assert norm_duration("1 week") == norm_duration("7 days") == 7
    assert norm_duration("Ongoing") == norm_duration("continue") == "ongoing"
    assert norm_duration("1 month") == 30


def test_strength():
    assert norm_strength("500 mg") == norm_strength("500mg") == (500.0, "mg")
    assert norm_strength("50 mcg") == (50.0, "mcg")


def test_drug_matching():
    assert same_drug("Amoxicillin + Clavulanic acid", "Co-amoxiclav", "Augmentin", None)
    assert same_drug("Paracetamol", "Acetaminophen", None, None)
    assert same_drug("Omeprazole", "Omeprazole", "Losec", "Losec")
    assert not same_drug("Omeprazole", "Furosemide", "Losec", "Lasix")
