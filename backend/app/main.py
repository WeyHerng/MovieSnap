from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes import upload
from dotenv import load_dotenv
load_dotenv()
import os
from app.routes import tmdb

app = FastAPI()

# Allow React frontend to talk to backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(upload.router)
app.include_router(tmdb.router)

@app.get("/")
def root():
    return {"message": "MovieSnap backend running "}

@app.get("/health")
def health():
    return {"status": "ok"}

@app.get("/debug/tmdb")
def debug_tmdb():
    return {"has_tmdb_token": bool(os.getenv("TMDB_READ_TOKEN"))}
