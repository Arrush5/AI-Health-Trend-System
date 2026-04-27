import os
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()
genai.configure(api_key=os.getenv("g"))
model = genai.GenerativeModel('gemini-flash-latest')

def analyze_clinical_data(resident_id: str, logs_data: list, timeframe: str = "weekly", baseline_fluid: int = 1500) -> str:
    """
    Uses Google Gemini to analyze physical health metrics. Adapts dynamically to daily or weekly timeframes.
    """
    clinical_logs = [log for log in logs_data if "fluid_intake_ml" in log and log.get("fluid_intake_ml") != "-"]

    if not clinical_logs:
        return "*No clinical data (fluids/appetite/behavior) recorded for this timeframe.*"

    formatted_context = f"Resident Target Baseline Fluid: {baseline_fluid}ml per day\n\n"
    logs_by_date = {}
    for log in clinical_logs:
        date = log.get("recording_date", "Unknown")
        if date not in logs_by_date:
            logs_by_date[date] = []
        logs_by_date[date].append(log)

    for date, logs in sorted(logs_by_date.items()):
        formatted_context += f"--- Date: {date} ---\n"
        for log in logs:
            shift = log.get("shift", "Unknown")
            fluid = log.get("fluid_intake_ml", 0)
            appetite = log.get("appetite_status", "Unknown")
            flags = ", ".join(log.get("behavior_flags", [])) or "None"
            formatted_context += f"[{shift} Shift]: Fluids: {fluid}ml | Appetite: {appetite} | Clinical Flags: {flags}\n"
        formatted_context += "\n"

    # --- DYNAMIC PROMPT LOGIC ---
    if timeframe == "daily":
        time_context = "a single day's shift logs"
        instructions = "Focus strictly on the shift-to-shift variations throughout this specific day. Do not invent long-term trends."
        headings = f"""
        ### Daily Clinical Snapshot
        (Summarize total fluid intake against the {baseline_fluid}ml baseline, and note appetite changes across today's shifts.)
        
        ### Shift-to-Shift Alerts
        (Highlight any immediate concerning drops in fluids or sudden appearance of negative clinical flags like confusion today.)
        
        ### Immediate Care Actions
        (Provide 1 actionable medical recommendation for the carers on the very next shift.)
        """
    else:
        time_context = "a 7-day trend of shift logs"
        instructions = "Look for deep, cumulative insights. Identify specific shifts where appetite consistently drops across multiple days. Highlight cascading symptoms (e.g., lower fluids on Monday leading to confusion on Wednesday)."
        headings = f"""
        ### 7-Day Health Trend
        (Analyze the cumulative fluid deficit/surplus over the week. Identify diurnal patterns, such as consistently poor intake during specific shifts.)
        
        ### Chronic Abnormality & Correlation Alert
        (Identify combinations of symptoms across days. For example, does poor sleep or low fluids consistently precede behavioral flags?)
        
        ### Proactive Care Recommendations
        (Provide 1 actionable, preventative medical recommendation to reduce emergency risk based on this week's data.)
        """

    prompt = f"""
    You are an expert Clinical Health AI analyzing {time_context} for an elderly resident (ID: {resident_id}).
    
    {instructions}
    
    Here is their chronological clinical data:
    {formatted_context}
    
    Provide a concise clinical snapshot formatted EXACTLY with these Markdown headings:
    {headings}
    """

    try:
        response = model.generate_content(prompt)
        return response.text
    except Exception as e:
        return f"*Gemini Clinical Generation Error: {str(e)}*"