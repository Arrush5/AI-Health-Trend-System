from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from apscheduler.schedulers.background import BackgroundScheduler
from datetime import datetime, timedelta
from ai_agent.social_analyzer import analyze_social_wellbeing
from ai_agent.clinical_analyzer import analyze_clinical_data
from backend.database import carers_collection, residents_collection, logs_collection, reports_collection, social_logs_collection
from backend.models import CarerCreate, CarerLogin, DailyLog, Resident, SocialLog 
from backend.auth import get_password_hash, verify_password
from bson import ObjectId

# --- BACKGROUND AUTOMATION (10 PM SCHEDULER) ---
def run_nightly_ai_analysis():
    """Runs at 10 PM to analyze both Physical and Social trends."""
    print(f"\n[{datetime.now()}] Waking up AI Orchestrator for 10 PM Batch Analysis...")
    
    today = datetime.today()
    today_str = today.strftime("%Y-%m-%d")
    
    # 1. Find all registered residents
    all_residents = list(residents_collection.find({}))
    
    for resident in all_residents:
        res_id = resident["resident_id"]
        
        # 2. Enforce the 7-Day Rule
        admission_date = datetime.strptime(resident["admission_date"], "%Y-%m-%d")
        days_since_admission = (today - admission_date).days
        
        if days_since_admission < 7:
            print(f"Skipping {res_id}: Only {days_since_admission} days since admission.")
            continue
            
        print(f"Analyzing 7-day trends for {res_id}...")
        
        try:
            # 1. Fetch the last 7 days of logs for this resident
            target_dt = datetime.strptime(today_str, "%Y-%m-%d")
            start_dt = target_dt - timedelta(days=6)
            query = {
                "resident_id": res_id,
                "recording_date": {"$gte": start_dt.strftime("%Y-%m-%d"), "$lte": today_str}
            }
            
            physical_logs_list = list(logs_collection.find(query).sort([("recording_date", 1), ("shift", 1)]))
            social_logs_list = list(social_logs_collection.find(query).sort([("recording_date", 1)]))
            combined_logs_list = physical_logs_list + social_logs_list
            
            if not combined_logs_list:
                print(f"Skipping {res_id}: No logs found for the past 7 days.")
                continue

            # 2. Call the AI Analyzers (Enforcing the 'weekly' timeframe)
            print(f"Calling Gemini for Clinical Analysis (weekly timeframe)...")
            clinical_report = analyze_clinical_data(
                resident_id=res_id, 
                logs_data=physical_logs_list, 
                timeframe="weekly",          
                baseline_fluid=1500
            )
            
            print(f"Calling Gemini for Social Analysis (weekly timeframe)...")
            social_report = analyze_social_wellbeing(
                resident_id=res_id, 
                logs_data=combined_logs_list, 
                timeframe="weekly"           
            )
            
            # 3. Stitch them together
            combined_report = f"{clinical_report}\n\n---\n\n{social_report}"
            
            # Generate exact timestamp
            exact_time = datetime.now().strftime("%Y-%m-%d %I:%M %p")
            
            reports_collection.update_one(
                {"resident_id": res_id, "generation_date": today_str},
                {"$set": {
                    "resident_id": res_id,
                    "generation_date": today_str,
                    "generated_at": exact_time, 
                    "report_type": "10 PM Automated Batch", 
                    "report_text": combined_report
                }},
                upsert=True
            )
            print(f"Generated & saved combined AI report for {res_id}")
            
        except Exception as e:
            print(f"Failed processing {res_id}: {e}")

@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler = BackgroundScheduler()
    # Runs exactly at 22:00 (10 PM) every day
    scheduler.add_job(run_nightly_ai_analysis, 'cron', hour=22, minute=00)

    scheduler.start()
    yield 
    scheduler.shutdown() 

app = FastAPI(title="Enterprise Wellness API", lifespan=lifespan)

# --- CORS CONFIGURATION ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, you'd put your exact frontend URL here
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- 1. AUTHENTICATION ENDPOINTS ---

@app.post("/carers/register", status_code=status.HTTP_201_CREATED)
def register_carer(carer: CarerCreate):
    """Registers a new carer and hashes their password."""
    if carers_collection.find_one({"carer_id": carer.carer_id}):
        raise HTTPException(status_code=400, detail="Carer ID already exists.")
    
    carer_dict = carer.model_dump()
    carer_dict["password"] = get_password_hash(carer.password) # Scramble the password
    
    carers_collection.insert_one(carer_dict)
    return {"message": "Carer registered successfully"}

@app.post("/carers/login")
def login_carer(credentials: CarerLogin):
    """Authenticates the carer. The frontend will use this to unlock the UI."""
    user = carers_collection.find_one({"carer_id": credentials.carer_id})
    if not user or not verify_password(credentials.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid Carer ID or Password")
    
    return {
        "carer_id": user["carer_id"],
        "carer_name": user["name"],
        "assigned_residents": user["assigned_residents"]
    }


# --- 2. RESIDENT & LOGGING ENDPOINTS ---

@app.post("/residents/")
def add_resident(resident: Resident, carer_id: str):
    """Adds a new resident and automatically assigns them to the logged-in carer."""
    if residents_collection.find_one({"resident_id": resident.resident_id}):
        raise HTTPException(status_code=400, detail="Resident ID already exists.")
    
    residents_collection.insert_one(resident.model_dump())
    
    carers_collection.update_one(
        {"carer_id": carer_id},
        {"$addToSet": {"assigned_residents": resident.resident_id}}
    )
    
    return {"message": "Resident added and assigned successfully."}

@app.post("/logs/physical")
def upsert_physical_log(log: DailyLog):
    """Saves a shift log. Enforces the strict rule that edits happen on the exact same day."""
    today_str = datetime.today().strftime("%Y-%m-%d")
    
    if log.recording_date != today_str:
        raise HTTPException(
            status_code=403, 
            detail="Security Violation: Logs can only be created or edited on the current day."
        )
        
    logs_collection.update_one(
        {"log_id": log.log_id}, 
        {"$set": log.model_dump()}, 
        upsert=True
    )
    return {"message": "Shift log saved/updated successfully."}

@app.post("/logs/social")
def upsert_social_log(log: SocialLog):
    """Saves a social/behavioral log to its own dedicated collection."""
    today_str = datetime.today().strftime("%Y-%m-%d")
    if log.recording_date != today_str:
        raise HTTPException(
            status_code=403, 
            detail="Logs can only be created or edited on the current day."
        )
        
    social_logs_collection.update_one(
        {"log_id": log.log_id}, 
        {"$set": log.model_dump()}, 
        upsert=True
    )
    return {"message": "Social log saved successfully."}


# --- 3. DASHBOARD & REPORTING ENDPOINTS ---

@app.get("/carers/{carer_id}/dashboard")
def get_dashboard(carer_id: str):
    """Fetches the high-level alert status for the logged-in carer's assigned residents."""
    user = carers_collection.find_one({"carer_id": carer_id})
    if not user:
        raise HTTPException(status_code=404, detail="Carer not found.")
        
    dashboard_data = []
    for res_id in user.get("assigned_residents", []):
        latest_report = reports_collection.find_one(
            {"resident_id": res_id}, sort=[("generation_date", -1)]
        )
        status_msg = "AI Report Available" if latest_report else "Stable"
        dashboard_data.append({"Resident ID": res_id, "Current Status": status_msg})

    return {"dashboard_summary": dashboard_data}

@app.get("/reports/{resident_id}/latest")
def get_latest_report(resident_id: str):
    """The frontend calls this to display the 10 PM AI analysis."""
    report = reports_collection.find_one(
        {"resident_id": resident_id}, sort=[("generation_date", -1)]
    )
    if not report:
        raise HTTPException(status_code=404, detail="No reports found.")
    
    report["_id"] = str(report["_id"])
    return report

# -------------------------------------------------------------------
# THE NEW ON-DEMAND DUAL-AI REPORTING ENDPOINT
# -------------------------------------------------------------------
@app.get("/reports/{resident_id}/ondemand")
def get_ondemand_report(resident_id: str, target_date: str, timeframe: str):
    """
    Generates a Dual-AI report. Now dynamically passes the timeframe to the AI agents.
    """
    target_dt = datetime.strptime(target_date, "%Y-%m-%d")
    query = {"resident_id": resident_id}
    
    if timeframe == "daily":
        query["recording_date"] = target_date
    elif timeframe == "weekly":
        start_dt = target_dt - timedelta(days=6)
        query["recording_date"] = {"$gte": start_dt.strftime("%Y-%m-%d"), "$lte": target_date}

    # Connect to the social database
    from backend.database import db
    social_logs_collection = db["social_logs"]

    # 1. Fetch from BOTH databases
    physical_logs_list = list(logs_collection.find(query).sort([("recording_date", 1), ("shift", 1)]))
    social_logs_list = list(social_logs_collection.find(query).sort([("recording_date", 1)]))
    
    # We combine them because OpenAI/Gemini (Social) needs the narrative notes from BOTH forms
    combined_logs_list = physical_logs_list + social_logs_list
    
    if not combined_logs_list:
        raise HTTPException(
            status_code=404, 
            detail=f"No logs found for {resident_id} in the selected timeframe."
        )
        
    # --- THE DUAL-AI ORCHESTRATION ---
    print(f"Calling Gemini for Clinical Analysis ({timeframe} timeframe)...")
    
    clinical_report = analyze_clinical_data(
        resident_id=resident_id, 
        logs_data=physical_logs_list, 
        timeframe=timeframe,          
        baseline_fluid=1500
    )
    
    print(f"Calling Gemini for Social Analysis ({timeframe} timeframe)...")
    
    # 👉 THE FIX: We also added `timeframe` here!
    social_report = analyze_social_wellbeing(
        resident_id=resident_id, 
        logs_data=combined_logs_list, 
        timeframe=timeframe            # <--- THIS IS THE MAGIC VARIABLE
    )
    
    # 2. Stitch the two AI reports together
    combined_report = f"{clinical_report}\n\n---\n\n{social_report}"
    
    # 3. Save a permanent copy to the database 
    exact_time = datetime.now().strftime("%Y-%m-%d %I:%M %p")
    report_id = f"{resident_id}-{target_date}-{timeframe}-{exact_time}"
    
    reports_collection.update_one(
        {"report_id": report_id},
        {"$set": {
            "report_id": report_id,
            "resident_id": resident_id,
            "generation_date": target_date,
            "generated_at": exact_time, 
            "timeframe": timeframe,
            "report_type": "On-Demand Generation", 
            "report_text": combined_report
        }},
        upsert=True
    )
    
    return {
        "generation_date": target_date,
        "generated_at": exact_time, 
        "timeframe": timeframe,
        "report_text": combined_report
    }

@app.get("/reports/{resident_id}/history")
def get_report_history(resident_id: str):
    """Fetches all saved AI reports from the reports collection."""
    # Sort by exact generation time, newest first
    reports_cursor = reports_collection.find({"resident_id": resident_id}).sort("generated_at", -1)
    reports_list = list(reports_cursor)
    
    if not reports_list:
        raise HTTPException(
            status_code=404, 
            detail=f"No saved reports found for {resident_id}."
        )
        
    for report in reports_list:
        report["_id"] = str(report["_id"])
        
    return {"reports": reports_list}

@app.get("/logs/{resident_id}/history")
def get_log_history(resident_id: str, target_date: str, timeframe: str):
    """Fetches BOTH Physical and Social logs and merges them into a single row per shift."""
    target_dt = datetime.strptime(target_date, "%Y-%m-%d")
    query = {"resident_id": resident_id}
    
    if timeframe == "daily":
        query["recording_date"] = target_date
    elif timeframe == "weekly":
        start_dt = target_dt - timedelta(days=6)
        query["recording_date"] = {"$gte": start_dt.strftime("%Y-%m-%d"), "$lte": target_date}

    physical_logs = list(logs_collection.find(query))
    social_logs = list(social_logs_collection.find(query))

    grouped_logs = {}

    for p in physical_logs:
        key = f"{p['recording_date']}_{p['shift']}"
        grouped_logs[key] = {
            "date": p["recording_date"],
            "shift": p["shift"],
            "logged_by": p["logged_by"],
            "fluids": p.get("fluid_intake_ml", "-"),
            "appetite": p.get("appetite_status", "-"),
            "mood": p.get("mood", "-"),
            "flags": p.get("behavior_flags", []),
            "notes": p.get("narrative_notes", ""),
            "activity": "-", 
            "engagement": "-" 
        }

    for s in social_logs:
        shift_val = s.get("shift", "Event")
        key = f"{s['recording_date']}_{shift_val}"

        if key in grouped_logs:
            grouped_logs[key]["activity"] = s.get("activity_category", "-")
            grouped_logs[key]["engagement"] = s.get("engagement_level", "-")
        else:
            grouped_logs[key] = {
                "date": s["recording_date"],
                "shift": shift_val,
                "logged_by": s["logged_by"],
                "fluids": "-",
                "appetite": "-",
                "mood": s.get("social_mood", "-"),
                "flags": [],
                "notes": s.get("narrative_notes", ""),
                "activity": s.get("activity_category", "-"),
                "engagement": s.get("engagement_level", "-")
            }

    unified_history = list(grouped_logs.values())
    
    shift_order = {"Morning": 1, "Afternoon": 2, "Evening": 3, "Night": 4, "Event": 5}
    
    unified_history.sort(
        key=lambda x: (x["date"], shift_order.get(x["shift"], 99)), 
        reverse=True
    )

    if not unified_history:
        raise HTTPException(
            status_code=404, 
            detail="No logs found for the selected timeframe."
        )

    return {"logs": unified_history}

@app.get("/carers/{carer_id}/missing-logs")
def get_missing_logs(carer_id: str):
    """Calculates missing shift logs for a carer's assigned residents for today."""
    user = carers_collection.find_one({"carer_id": carer_id})
    if not user:
        raise HTTPException(status_code=404, detail="Carer not found.")

    today_str = datetime.today().strftime("%Y-%m-%d")
    missing_report = []
    
    # At 9 PM, Night shift hasn't happened yet, so we only audit these three:
    expected_shifts = ["Morning", "Afternoon", "Evening"] 

    for res_id in user.get("assigned_residents", []):
        # Fetch all physical logs for this resident today
        logs_today = list(logs_collection.find({
            "resident_id": res_id,
            "recording_date": today_str
        }))
        
        # Extract just the shift names they logged
        logged_shifts = [log.get("shift") for log in logs_today]

        # Find which expected shifts are NOT in the logged shifts
        missing = [shift for shift in expected_shifts if shift not in logged_shifts]

        if missing:
            missing_report.append({
                "resident_id": res_id,
                "missing_shifts": missing
            })

    return {"missing_logs": missing_report}