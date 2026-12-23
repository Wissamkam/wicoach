#!/usr/bin/env python3
"""Télécharge les photos d'exercices (free-exercise-db, domaine public) : 2 images par mouvement."""
import json, urllib.request
from pathlib import Path

ICI = Path(__file__).resolve().parent.parent
BASE = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/"
CHOIX = {
 "diamond": "Push-Ups_-_Close_Triceps_Position", "pompes-larges": "Push-Up_Wide", "upper-pompes": "Push-Up_Wide",
 "dips": "Dips_-_Chest_Version", "incline": "Barbell_Incline_Bench_Press_-_Medium_Grip", "incline-db": "Incline_Dumbbell_Press",
 "butterfly": "Butterfly", "upper-butterfly": "Butterfly", "shoulder": "Dumbbell_Shoulder_Press", "shoulder-db": "Dumbbell_Shoulder_Press",
 "cable": "Cable_Crossover", "lat-raise": "Side_Lateral_Raise", "lat-raise-u": "Side_Lateral_Raise", "flys": "Dumbbell_Flyes",
 "pullup-wide": "Pullups", "pullup-close": "Chin-Up", "upper-tractions": "Pullups", "lat-pull": "Full_Range-Of-Motion_Lat_Pulldown",
 "pull-or-lat": "Full_Range-Of-Motion_Lat_Pulldown", "triangle": "Close-Grip_Front_Lat_Pulldown", "hammer": "Hammer_Curls",
 "ez": "EZ-Bar_Curl", "curl": "Barbell_Curl", "row-cable": "Seated_Cable_Rows", "row-db": "One-Arm_Dumbbell_Row",
 "kelso": "Dumbbell_Shrug", "rear-delt": "Cable_Rear_Delt_Fly", "pullover": "Straight-Arm_Pulldown",
 "velo": "Bicycling_Stationary", "velo-l": "Bicycling_Stationary", "leg-ext": "Leg_Extensions", "leg-ext-s": "Leg_Extensions",
 "leg-curl": "Lying_Leg_Curls", "leg-curl-s": "Seated_Leg_Curl", "squat": "Goblet_Squat", "abs": "Ab_Crunch_Machine",
 "calves": "Standing_Calf_Raises", "calves-s": "Seated_Calf_Raise", "abduction": "Thigh_Abductor", "abduction-l": "Thigh_Abductor",
 "planche": "Plank", "press": "Leg_Press", "fentes": "Dumbbell_Lunges", "triceps": "Triceps_Pushdown",
}
ok = {}
for app_id, nom in CHOIX.items():
    dossier = ICI / "photos-exos" / nom
    dossier.mkdir(parents=True, exist_ok=True)
    try:
        for i in (0, 1):
            f = dossier / f"{i}.jpg"
            if not f.exists():
                with urllib.request.urlopen(f"{BASE}{nom}/{i}.jpg", timeout=30) as r:
                    data = r.read()
                if not data.startswith(b"\xff\xd8"):
                    raise ValueError("pas une image JPEG")
                f.write_bytes(data)
        ok[app_id] = nom
    except Exception as e:
        print("manquante :", nom, e)
(ICI / "photos.js").write_text("window.PHOTOS = " + json.dumps(ok) + ";\n", "utf-8")
print(len(ok), "exercices avec photos,", sum(f.stat().st_size for f in (ICI / "photos-exos").rglob("*.jpg")) // 1024, "Ko")
