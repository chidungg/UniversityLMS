# University LMS — AI Service (RAG & Document Ingestion)

Internal Python FastAPI microservice handling document parsing (`PDF`, `DOCX`, `PPTX`), token-based chunking, BGE-M3 dense/sparse embeddings, Qdrant vector storage, and Gemini grounded answer generation with citation validation.

---

## 1. Yêu cầu môi trường (Prerequisites)

- **Python**: `3.11` – `3.13` (khuyến nghị `3.13`, đã kiểm thử trên `3.13.15`)
- **Docker & Docker Compose** (để chạy Qdrant Vector Database)
- **Google Gemini API Key** (tạo tại [Google AI Studio](https://aistudio.google.com/apikey))
- **Dung lượng trống**: tối thiểu ~5–6 GB (bao gồm PyTorch, thư viện Python và cache model `BAAI/bge-m3` tải về ở lần chạy đầu tiên)

---

## 2. Hướng dẫn cài đặt từng bước

### Bước 1: Khởi chạy Qdrant Vector Database

```bash
cd ai-service
docker compose -f compose.qdrant.yml up -d
```

Kiểm tra Qdrant đã chạy ở cổng `6333`:

```bash
curl http://127.0.0.1:6333/collections
```

### Bước 2: Tạo môi trường ảo (Virtual Environment) và cài đặt thư viện

**Trên Windows (PowerShell):**

```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

> Nếu PowerShell báo lỗi chặn chạy script (`ExecutionPolicy`), chạy trước lệnh:
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

**Trên macOS / Linux:**

```bash
cd ai-service
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### Bước 3: Cấu hình biến môi trường

Tạo file `.env` từ mẫu `.env.example`:

**Windows (PowerShell):**

```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

Mở `ai-service/.env` và điền giá trị thực tế:

```env
# Chuỗi bí mật dùng chung với backend/.env (AI_INTERNAL_API_KEY)
AI_INTERNAL_API_KEY=your_shared_internal_api_key

# Địa chỉ Qdrant (mặc định http://127.0.0.1:6333)
QDRANT_URL=http://127.0.0.1:6333

# Google Gemini API Key
GEMINI_API_KEY=your_gemini_api_key

# Tùy chọn model Gemini (mặc định: gemini-3.5-flash-lite)
# GEMINI_MODEL=gemini-3.5-flash-lite
```

> **Quan trọng:** Giá trị `AI_INTERNAL_API_KEY` trong `ai-service/.env` và `backend/.env` **phải giống hệt nhau**.

### Bước 4: Khởi chạy AI Service

Chạy bằng `uvicorn` kèm `--env-file .env` để tự động nạp biến môi trường:

**Windows (PowerShell):**

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --env-file .env
```

**macOS / Linux:**

```bash
./.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --env-file .env
```

### Bước 5: Kiểm tra dịch vụ hoạt động

```bash
curl http://127.0.0.1:8001/health
```

Kết quả mong đợi:

```json
{"status":"ok","service":"university-lms-ai"}
```

---

## 3. Lưu ý khi vận hành & Xử lý lỗi thường gặp

- **Lần đầu upload tài liệu / hỏi đáp sẽ chậm hơn (~1–3 phút):** Model `BAAI/bge-m3` (~2.2 GB) sẽ được Hugging Face tự động tải về bộ nhớ đệm cục bộ trong lần embed đầu tiên. Các lần sau chạy hoàn toàn từ cache.
- **Lỗi `503 Service Unavailable` trên các route `/internal/*`:** Do thiếu `AI_INTERNAL_API_KEY` khi khởi chạy `uvicorn`. Hãy đảm bảo bạn chạy kèm `--env-file .env` hoặc export biến môi trường trước khi khởi động.
- **Lỗi `401 Unauthorized`:** Do `AI_INTERNAL_API_KEY` giữa `backend/.env` và `ai-service/.env` không khớp.
- **Tài liệu hỗ trợ lập chỉ mục AI:** `.pdf`, `.docx`, `.pptx` (tối đa 50 MB).
- **Bảo mật:** Không mở cổng `8001` trực tiếp ra trình duyệt hoặc frontend; mọi yêu cầu đều phải đi qua Node.js Backend (`backend/`).
