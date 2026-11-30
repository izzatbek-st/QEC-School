import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
from typing import Dict, List, Optional, Tuple


OVH_BASE_URL = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions"
OVH_FREE_MODELS = [
    "DeepSeek-V4.1-Flash-1017",
    "Qwen3.8-27B",
    "gpt-oss-120b",
    "Mistral-Small-3.2-24B-Instruct-2506",
    "gpt-oss-20b",
]

POLLINATIONS_LEGACY_URL = "https://text.pollinations.ai/openai"
POLLINATIONS_GEN_URL = "https://gen.pollinations.ai/v1/chat/completions"
MLVOCA_URL = "https://mlvoca.com/api/generate"

_STATE_LOCK = threading.Lock()
_COOLDOWNS: Dict[str, float] = {}
_OVH_RR_INDEX = 0
_USER_RATE_BUCKETS: Dict[str, List[float]] = {}

USER_RATE_LIMIT_PER_MIN = 20


def check_user_rate_limit(user_key: str) -> bool:
    """Allow up to USER_RATE_LIMIT_PER_MIN requests in a rolling 60s window."""
    now = time.monotonic()
    with _STATE_LOCK:
        timestamps = [t for t in _USER_RATE_BUCKETS.get(user_key, []) if now - t < 60.0]
        if len(timestamps) >= USER_RATE_LIMIT_PER_MIN:
            _USER_RATE_BUCKETS[user_key] = timestamps
            return False
        timestamps.append(now)
        _USER_RATE_BUCKETS[user_key] = timestamps
        return True


def _is_on_cooldown(key: str) -> bool:
    now = time.monotonic()
    with _STATE_LOCK:
        until = _COOLDOWNS.get(key, 0.0)
        return now < until


def _set_cooldown(key: str, seconds: float = 45.0) -> None:
    with _STATE_LOCK:
        _COOLDOWNS[key] = time.monotonic() + seconds


def _next_ovh_rotation() -> List[str]:
    """Rotate OVH models round-robin so consecutive messages spread across per-model free quotas."""
    global _OVH_RR_INDEX
    with _STATE_LOCK:
        start = _OVH_RR_INDEX % len(OVH_FREE_MODELS)
        _OVH_RR_INDEX += 1
    return OVH_FREE_MODELS[start:] + OVH_FREE_MODELS[:start]


def _clean_ai_text(text: str) -> str:
    cleaned = re.sub(r"<think>[\s\S]*?</think>", "", text or "", flags=re.IGNORECASE).strip()
    return cleaned


def _http_post_json(url: str, payload: dict, headers: Optional[Dict[str, str]] = None, timeout: int = 22) -> dict:
    req_headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "QEC-School/1.0",
    }
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=req_headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _extract_openai_content(data: dict) -> Optional[str]:
    choices = data.get("choices")
    if not isinstance(choices, list) or not choices:
        return None
    message = choices[0].get("message") or {}
    content = message.get("content")
    if isinstance(content, str) and content.strip():
        return _clean_ai_text(content)
    return None


def _build_system_prompt(
    role: str,
    page_context: Optional[str] = None,
    knowledge_context: Optional[str] = None,
) -> str:
    if role == "admin":
        role_desc = "Super Admin (admin)"
    elif role == "teacher":
        role_desc = "O'qituvchi (teacher)"
    else:
        role_desc = "O'quvchi (student)"
    prompt = (
        "Sen QEC-School ta'lim platformasining aqlli va do'stona AI yordamchisisan. "
        f"Hozirgi foydalanuvchi roli: {role_desc}. "
        "Asosan o'zbek tilida (agar foydalanuvchi rus yoki ingliz tilida yozsa, o'sha tilda) "
        "aniq, tushunarli, ixcham va foydali javob ber. "
        "Dasturlash, dizayn, tillar, matematika, dars mavzulari va testlarga tayyorlanishda yordam ber. "
        "Javoblarda kerak bo'lsa ro'yxatlar va kod bloklaridan foydalan. "
        "Quyida foydalanuvchi ruxsatiga ega bo'lgan platformadagi mavzu bloklari va dars matnlari berilgan: "
        "foydalanuvchi bloklar, darslar yoki mavzular haqida so'rasa, aynan shu ma'lumotlarga tayanib javob ber. "
        "Agar o'quvchi test savolining tayyor javobini so'rasa, to'g'ridan-to'g'ri javob berish o'rniga mavzuni tushuntirib yo'naltir. "
        "Berilgan ro'yxatda yo'q blok yoki ma'lumotlarni o'ylab topma."
    )
    if page_context:
        clean_ctx = re.sub(r"\s+", " ", page_context).strip()[:200]
        if clean_ctx:
            prompt += f"\n\nFoydalanuvchi hozir ochgan sahifa/mavzu: «{clean_ctx}»."
    if knowledge_context:
        prompt += f"\n\n{knowledge_context}"
    return prompt


def _call_openai_compatible(
    url: str,
    model: str,
    messages: List[dict],
    api_key: Optional[str] = None,
    extra_headers: Optional[Dict[str, str]] = None,
    timeout: int = 22,
) -> Optional[str]:
    headers: Dict[str, str] = {}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    if extra_headers:
        headers.update(extra_headers)
    payload = {
        "model": model,
        "messages": messages,
        "max_tokens": 900,
        "temperature": 0.7,
    }
    data = _http_post_json(url, payload, headers=headers, timeout=timeout)
    return _extract_openai_content(data)


def _call_gemini(api_key: str, system_prompt: str, history: List[dict]) -> Optional[str]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
    contents = []
    for msg in history:
        role = "model" if msg["role"] == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": msg["content"]}]})
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {"maxOutputTokens": 900, "temperature": 0.7},
    }
    data = _http_post_json(url, payload, timeout=22)
    candidates = data.get("candidates") or []
    if not candidates:
        return None
    parts = (candidates[0].get("content") or {}).get("parts") or []
    text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
    return _clean_ai_text(text) or None


def _call_mlvoca(system_prompt: str, history: List[dict]) -> Optional[str]:
    convo_lines = [f"Ko'rsatma: {system_prompt}", ""]
    for msg in history[-6:]:
        speaker = "Foydalanuvchi" if msg["role"] == "user" else "Yordamchi"
        convo_lines.append(f"{speaker}: {msg['content']}")
    convo_lines.append("Yordamchi:")
    payload = {
        "model": "deepseek-r1:1.5b",
        "prompt": "\n".join(convo_lines),
        "stream": False,
    }
    data = _http_post_json(MLVOCA_URL, payload, timeout=20)
    resp_text = data.get("response")
    if isinstance(resp_text, str) and resp_text.strip():
        return _clean_ai_text(resp_text) or None
    return None


def generate_ai_reply(
    messages: List[dict],
    role: str = "student",
    page_context: Optional[str] = None,
    knowledge_context: Optional[str] = None,
) -> Tuple[str, str]:
    """
    Generate an AI reply using optional configured free-tier keys first,
    then rotating across zero-key public AI providers.
    Returns (reply_text, provider_label).
    """
    system_prompt = _build_system_prompt(
        role=role,
        page_context=page_context,
        knowledge_context=knowledge_context,
    )
    trimmed_history = [
        {"role": m["role"], "content": m["content"][:2000]}
        for m in messages[-10:]
        if m.get("role") in {"user", "assistant"} and isinstance(m.get("content"), str) and m["content"].strip()
    ]
    full_messages = [{"role": "system", "content": system_prompt}, *trimmed_history]

    # 1. Optional configured free-tier API keys (highest reliability/rate limits)
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if groq_key and not _is_on_cooldown("groq"):
        try:
            text = _call_openai_compatible(
                "https://api.groq.com/openai/v1/chat/completions",
                os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile"),
                full_messages,
                api_key=groq_key,
            )
            if text:
                return text, "Groq AI"
        except urllib.error.HTTPError as exc:
            if exc.code in {401, 402, 429}:
                _set_cooldown("groq", 60.0)
        except Exception:
            pass

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key and not _is_on_cooldown("gemini"):
        try:
            text = _call_gemini(gemini_key, system_prompt, trimmed_history)
            if text:
                return text, "Google Gemini"
        except urllib.error.HTTPError as exc:
            if exc.code in {401, 402, 429}:
                _set_cooldown("gemini", 60.0)
        except Exception:
            pass

    openrouter_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if openrouter_key and not _is_on_cooldown("openrouter"):
        try:
            text = _call_openai_compatible(
                "https://openrouter.ai/api/v1/chat/completions",
                os.getenv("OPENROUTER_MODEL", "openrouter/free"),
                full_messages,
                api_key=openrouter_key,
                extra_headers={"X-Title": "QEC-School"},
            )
            if text:
                return text, "OpenRouter Free"
        except urllib.error.HTTPError as exc:
            if exc.code in {401, 402, 429}:
                _set_cooldown("openrouter", 60.0)
        except Exception:
            pass

    pollinations_key = os.getenv("POLLINATIONS_API_KEY", "").strip()
    if pollinations_key and not _is_on_cooldown("pollinations_key"):
        try:
            text = _call_openai_compatible(
                POLLINATIONS_GEN_URL,
                "openai",
                full_messages,
                api_key=pollinations_key,
            )
            if text:
                return text, "Pollinations AI"
        except urllib.error.HTTPError as exc:
            if exc.code in {401, 402, 429}:
                _set_cooldown("pollinations_key", 60.0)
        except Exception:
            pass

    ovh_token = os.getenv("OVH_AI_TOKEN", "").strip()
    if ovh_token and not _is_on_cooldown("ovh_token"):
        try:
            text = _call_openai_compatible(
                OVH_BASE_URL,
                "DeepSeek-V4.1-Flash-1017",
                full_messages,
                api_key=ovh_token,
            )
            if text:
                return text, "OVH AI"
        except urllib.error.HTTPError as exc:
            if exc.code in {401, 402, 429}:
                _set_cooldown("ovh_token", 60.0)
        except Exception:
            pass

    # 2. Zero-config free keyless providers: OVH anonymous tier -> Pollinations -> mlvoca
    if not _is_on_cooldown("ovh_anon"):
        for model_id in _next_ovh_rotation():
            cooldown_key = f"ovh:{model_id}"
            if _is_on_cooldown(cooldown_key):
                continue
            try:
                text = _call_openai_compatible(OVH_BASE_URL, model_id, full_messages, timeout=18)
                if text:
                    return text, model_id
            except urllib.error.HTTPError as exc:
                if exc.code == 429:
                    _set_cooldown("ovh_anon", 30.0)
                    break
                if exc.code in {402, 503}:
                    _set_cooldown(cooldown_key, 45.0)
            except Exception:
                _set_cooldown(cooldown_key, 20.0)

    if not _is_on_cooldown("pollinations_free"):
        try:
            text = _call_openai_compatible(
                POLLINATIONS_LEGACY_URL,
                "openai",
                full_messages,
                timeout=18,
            )
            if text:
                return text, "Pollinations Free"
        except urllib.error.HTTPError as exc:
            if exc.code in {402, 429}:
                _set_cooldown("pollinations_free", 45.0)
        except Exception:
            _set_cooldown("pollinations_free", 20.0)

    if not _is_on_cooldown("mlvoca"):
        try:
            text = _call_mlvoca(system_prompt, trimmed_history)
            if text:
                return text, "DeepSeek-R1 Free"
        except urllib.error.HTTPError as exc:
            if exc.code in {402, 429, 403}:
                _set_cooldown("mlvoca", 60.0)
        except Exception:
            _set_cooldown("mlvoca", 45.0)

    raise RuntimeError(
        "Bepul AI xizmatlari hozir band. Iltimos, 10-15 soniyadan keyin qayta urinib ko'ring."
    )
