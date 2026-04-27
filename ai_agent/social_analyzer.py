import os
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()
genai.configure(api_key=os.getenv("g"))
model = genai.GenerativeModel('gemini-flash-latest')

def analyze_social_wellbeing(resident_id: str, logs_data: list, timeframe: str = "weekly") -> str:
    """
    Uses Google Gemini to analyze narrative notes and mood trends. Adapts dynamically to daily or weekly timeframes.
    """
    meaningful_logs = [
        log for log in logs_data 
        if log.get("narrative_notes") or log.get("behavior_flags") or log.get("mood") != "Neutral"
    ]

    if not meaningful_logs:
        return "*No significant social or behavioral notes recorded.*"

    formatted_context = ""
    for log in meaningful_logs:
        date = log.get("recording_date", "Unknown")
        shift = log.get("shift", "Unknown")
        mood = log.get("mood", "Neutral")
        flags = ", ".join(log.get("behavior_flags", [])) or "None"
        notes = log.get("narrative_notes", "No notes.")
        activity = log.get("activity_category", "None")
        engagement = log.get("engagement_level", "N/A")
        
        formatted_context += f"- [{date} | {shift}] Mood: {mood} | Flags: {flags} | Activity: {activity} ({engagement}) | Notes: {notes}\n"

    # --- DYNAMIC PROMPT LOGIC ---
    if timeframe == "daily":
        time_context = "a single day's care logs"
        instructions = "Focus on the resident's immediate mood fluctuations today and their reactions to specific activities."
        headings = """
        ### Today's Behavioral Profile
        (Brief summary of their mood changes and engagement levels across today's shifts.)
        
        ### Immediate Distress Risk
        (Assess as LOW, MEDIUM, or HIGH based strictly on today's events, and briefly explain why.)
        
        ### Next-Shift Interventions
        (Provide 1 actionable, non-clinical recommendation for the carers taking over the next shift.)
        """
    else:
        time_context = "a 7-day trend of care logs"
        instructions = "Look for deep behavioral patterns. Identify diurnal mood shifts (e.g., 'sundowning' in the evenings). Correlate specific activities to mood improvements. Track if negative behaviors are isolated or emerging chronic patterns."
        headings = """
        ### Weekly Emotional Trajectory
        (Analyze their overarching mood trajectory. Are they becoming more withdrawn over the week? Do specific times of day trigger anxiety?)
        
        ### Chronic Isolation / Depression Risk
        (Assess as LOW, MEDIUM, or HIGH based on the week's patterns, and explain the chronic risk factors.)
        
        ### Long-Term Engagement Strategy
        (Provide 1-2 actionable, structural recommendations for the care staff to improve social engagement next week.)
        """

    prompt = f"""
    You are an expert Geriatric Social Worker analyzing {time_context} for an elderly resident (ID: {resident_id}).
    
    {instructions}
    Your goal is to detect signs of social isolation, cognitive decline, or emotional distress based on the narrative notes, activities, and moods.
    Be concise, highly professional, and medically objective. Do not diagnose; only assess risk.
    
    Here is the data:
    {formatted_context}
    
    Please provide a brief report formatted exactly with these Markdown headings:
    {headings}
    """

    try:
        response = model.generate_content(prompt)
        return response.text
    except Exception as e:
        return f"*Gemini Social Generation Error: {str(e)}*"