from fastapi import FastAPI
from app.api.ingestion import router as ingestion_router
from app.api.rag import router as rag_router
app = FastAPI(title="University LMS AI Service")

app.include_router(ingestion_router)
app.include_router(rag_router)

@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "university-lms-ai"
    }