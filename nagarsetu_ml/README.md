# NagarSetu ML Service

Lightweight, zero-dependency ML classification service for the NagarSetu civic platform.

## Features
- **Category classification** — keyword-based incident categorization
- **Severity estimation** — heuristic severity scoring from text
- **Child safety detection** — multi-tier keyword detection for child-related emergencies
- **Duplicate detection** — TF-IDF cosine similarity for finding similar incidents
- **Corruption NER** — keyword extraction for corruption-related entities

## Quick Start

```bash
cd nagarsetu_ml
pip install -r requirements.txt
python -m uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/incident/analyze` | Full incident analysis pipeline |
| POST | `/duplicates/check` | Check for similar incidents |

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `MONGODB_URI` | `mongodb://localhost:27017/nagarsetu` | MongoDB connection |
| `ML_PORT` | `8000` | Server port |
| `GROQ_API_KEY` | _(empty)_ | Optional: Groq API for deep NLP |
| `GEMINI_API_KEY` | _(empty)_ | Optional: Gemini API fallback |
