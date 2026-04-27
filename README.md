# Predictive Wellness Trend System

A multi-tenant, AI-powered health monitoring and trend analysis system designed specifically for geriatric care facilities. This platform provides shift-based logging of physical and social data and utilizes advanced AI models to predict wellness trends, ensuring proactive and personalized care.

## Features

* **Shift-Based Logging:** Structured tracking of both clinical/physical metrics and social wellbeing observations across different care shifts.
* **Dual-AI Trend Analysis:** Automated nightly analysis of patient data to detect emerging health or social trends.
* **Secure & Multi-Tenant:** Built to support multiple care facilities securely, with robust password hashing and tenant isolation.
* **Admission Rule Enforcement:** AI analysis is strategically triggered only after a patient has a minimum 7-day history logged in the system, ensuring data reliability.

## Architecture & Technologies

### Backend (`/backend`)
* **Framework:** FastAPI
* **Database:** MongoDB
* **Security:** bcrypt for secure password hashing
* **Automation:** APScheduler for executing automated nightly analysis tasks

### AI Agent (`/ai_agent`)
The system employs a dual-AI strategy to separate clinical and social processing for optimal accuracy and cost-efficiency:
* **Subcase 1 (Clinical Trend Analysis):** Powered by **Google Gemini Flash** to analyze physical health metrics and flag potential medical concerns.
* **Subcase 2 (Social Wellbeing & Sentiment):** Powered by **Google Gemini Flash** to evaluate social engagement, mood, and overall emotional wellness.

### Frontend (`/frontend`)
* Lightweight, responsive interface built with vanilla JavaScript, HTML, and CSS.

## Repository Structure

```text
├── ai_agent/          # Dual-AI logic, prompt structures, and API integrations
├── backend/           # FastAPI application, database routing, and background schedulers
├── frontend/          # Client-side web application interface (HTML/CSS/JS)
├── requirements.txt   # Python dependency list
└── README.md          # Project documentation
```
## Getting Started
### Prerequisites
- Python 3.9+
- Active MongoDB instance (Local or Atlas)
- API key for Google Gemini

### Installation
**1. Clone the repository:**
```bash
git clone https://github.com/Arrush5/AI-Health-Trend-System.git
cd AI-Health-Trend-System
```

**2. Install backend dependencies:**
```bash
pip install -r requirements.txt
```

**3. Environment Setup:**

Create a `.env file` in the `/backend` and `/ai_agent` directories (or root, depending on your config loader) and add the necessary environment variables:
```code snippet
MONGODB_URI=your_mongodb_connection_string
g=your_gemini_key
```

**4. Run the FastAPI server:**

Navigate to the backend directory and start the Uvicorn server:
```bash
cd backend
uvicorn main:app --reload
```

**5. Launch the Frontend:**

Serve the `/frontend` directory using any standard web server (e.g., Live Server extension in VS Code, or Python's built-in `http.server`).

## Automated Workflows
The system uses `APScheduler` to run a nightly batch job. This job queries MongoDB for patients who have met the 7-day minimum data threshold, formats their shift-based logs, and dispatches the data to the respective AI agents for clinical and social trend reporting. This happens at 10 pm daily