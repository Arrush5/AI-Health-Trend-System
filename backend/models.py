from pydantic import BaseModel
from typing import List, Optional

# --- RESIDENT MODELS ---
class Resident(BaseModel):
    resident_id: str
    name: str
    age: int
    baseline_fluid_intake_ml: int
    admission_date: str  # Format: YYYY-MM-DD. Used to enforce the 7-day wait rule.

# --- CARER MODELS ---
class CarerCreate(BaseModel):
    carer_id: str
    password: str
    name: str
    assigned_residents: List[str]

class CarerLogin(BaseModel):
    carer_id: str
    password: str

# --- LOGGING MODELS ---
class DailyLog(BaseModel):
    log_id: str          # Essential for editing an existing log (e.g., "RES-001-2026-03-26-Morning")
    resident_id: str
    recording_date: str  # Format: YYYY-MM-DD
    shift: str           # Must be: "Morning", "Afternoon", or "Evening"
    fluid_intake_ml: int
    appetite_status: str # "Good", "Fair", "Poor"
    mood: str
    behavior_flags: List[str] = []
    narrative_notes: Optional[str] = ""
    logged_by: str       # Tracks which carer submitted this specific shift

class SocialLog(BaseModel):
    log_id: str
    resident_id: str
    recording_date: str
    shift: str           # Must be: "Morning", "Afternoon", or "Evening"
    activity_category: str  # e.g., "Group Activity", "Family Visit", "1-on-1 Time", "Stayed in Room"
    engagement_level: str   # e.g., "Highly Engaged", "Passive Observer", "Refused to Participate"
    social_mood: str        # e.g., "Cheerful", "Anxious", "Irritable", "Withdrawn"
    narrative_notes: Optional[str] = ""
    logged_by: str
