# Reporting-lag cutoff: rows reported within the last N days are dropped.
# p95 lag measured at 10 days, rounded up because late reports are missing from the distribution itself.
LAG_CUTOFF_DAYS = 14

# Weekday indices (Mon=0) per day group.
DAY_GROUPS = {"Mon_Thu": (0, 1, 2, 3), "Friday": (4,), "Weekend": (5, 6)}

MIN_ROWS = 25_000
REQUIRED_COLUMNS = [
    "ANGELEGT_AM",
    "TATZEIT_ANFANG_DATUM",
    "TATZEIT_ANFANG_STUNDE",
    "TATZEIT_ENDE_DATUM",
    "TATZEIT_ENDE_STUNDE",
    "LOR",
    "SCHADENSHOEHE",
    "VERSUCH",
    "ART_DES_FAHRRADS",
    "DELIKT",
    "ERFASSUNGSGRUND",
]

# Time bands by hour of day.
TIME_BANDS = {
    "Morning": tuple(range(6, 11)),
    "Afternoon": tuple(range(11, 17)),
    "Evening": tuple(range(17, 22)),
    "Night": (22, 23, 0, 1, 2, 3, 4, 5),
}
