# backend/app/routes/tmdb.py
import os
import requests
from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/tmdb", tags=["tmdb"])

TMDB_READ_TOKEN = os.getenv("TMDB_READ_TOKEN")
TMDB_BASE = "https://api.themoviedb.org/3"
IMG_W500 = "https://image.tmdb.org/t/p/w500"


def tmdb_get(path: str, params: dict | None = None):
    if not TMDB_READ_TOKEN:
        raise HTTPException(status_code=500, detail="TMDB_READ_TOKEN not set")

    headers = {"Authorization": f"Bearer {TMDB_READ_TOKEN}"}
    r = requests.get(f"{TMDB_BASE}{path}", headers=headers, params=params, timeout=12)

    if r.status_code >= 400:
        raise HTTPException(status_code=r.status_code, detail=r.text)

    return r.json()


@router.get("/search")
def search_multi(q: str = Query(..., min_length=1), page: int = 1):
    """
    Search movies + TV in one call (good for Netflix screenshots).
    """
    data = tmdb_get(
        "/search/multi",
        params={"query": q, "page": page, "include_adult": "false"},
    )

    results = []
    for item in data.get("results", []):
        media_type = item.get("media_type")
        if media_type not in ("movie", "tv"):
            continue  # skip people

        title = item.get("title") if media_type == "movie" else item.get("name")
        date = item.get("release_date") if media_type == "movie" else item.get("first_air_date")

        poster_path = item.get("poster_path")
        poster_url = f"{IMG_W500}{poster_path}" if poster_path else None

        results.append(
            {
                "id": item.get("id"),
                "media_type": media_type,
                "title": title,
                "poster_path": poster_path,
                "release_date": date,
                "date": date,
                "overview": item.get("overview"),
                "vote_average": item.get("vote_average"),
                "vote_count": item.get("vote_count"),
                "poster_url": poster_url,
            }
        )

    return {
        "query": q,
        "page": data.get("page", page),
        "total_pages": data.get("total_pages"),
        "results": results,
        "attribution_notice": "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    }


@router.get("/details")
def get_details(
    type: str = Query(..., pattern="^(movie|tv)$"),
    id: int = Query(..., ge=1),
):
    """
    Fetch full details for a movie/tv item (genres, runtime, seasons, vote stats, overview, dates, etc.).
    """
    return tmdb_get(f"/{type}/{id}", params={"language": "en-GB"})


@router.get("/credits")
def get_credits(
    type: str = Query(..., pattern="^(movie|tv)$"),
    id: int = Query(..., ge=1),
):
    """
    Fetch credits for a movie/tv item (cast/crew).
    """
    return tmdb_get(f"/{type}/{id}/credits", params={"language": "en-GB"})


@router.get("/similar")
def get_similar(
    type: str = Query(..., pattern="^(movie|tv)$"),
    id: int = Query(..., ge=1),
    page: int = 1,
):
    """
    Fetch similar titles for a movie/tv item.
    """
    return tmdb_get(f"/{type}/{id}/similar", params={"language": "en-GB", "page": page})