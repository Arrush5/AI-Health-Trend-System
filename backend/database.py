import os
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv()
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/")

client = MongoClient(MONGO_URI)
db = client["health_trend_db_v2"]

# Our 4 core collections
carers_collection = db["carers"]
residents_collection = db["residents"]
logs_collection = db["logs"]
reports_collection = db["reports"]
social_logs_collection = db["social_logs"]