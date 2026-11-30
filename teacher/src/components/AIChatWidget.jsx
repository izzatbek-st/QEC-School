import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { API_URL, apiFetch } from '../api';
import './AIChatWidget.css';

const AI_CHAT_ENDPOINT = `${API_URL.replace(/\/teacher$/, '')}/ai/chat`;
let messageCounter = 0;

function nextMessageId(prefix) {
  messageCounter += 1;
  return `${prefix}_${messageCounter}`;
}

const WELCOME_MESSAGES = {
  student:
    "Assalomu alaykum! Men QEC-School AI yordamchisiman. Dars mavzulari, murakkab tushunchalar, dasturlash yoki testlarga tayyorlanishda yordam beraman. Savolingizni yozing!",
  teacher:
    "Assalomu alaykum! Men QEC-School AI yordamchisiman. Dars rejasi, mavzu tushuntirishi yoki test savollari tayyorlashda yordam beraman. Nimadan boshlaymiz?",
  admin:
    "Assalomu alaykum! Men QEC-School Super Admin AI yordamchisiman. Platforma bloklari, test savollari, o'quv kontenti va boshqaruv bo'yicha yordam bera olaman.",
};

const QUICK_PROMPTS = {
  student: [
    'Platformadagi mavzu bloklarim haqida ayt',
    'Bu mavzuni sodda tilda tushuntir',
    'Menga amaliy misol keltir',
  ],
  teacher: [
    'Platformadagi mavzu bloklari haqida ayt',
    "Mavzu bo'yicha 5 ta test savoli tuz",
    'Dars rejasini tuzib ber',
  ],
  admin: [
    'Platformadagi mavzu bloklari haqida ayt',
    "Mavzu bo'yicha 5 ta test savoli tuz",
    'Dars rejasini tuzib ber',
  ],
};

function createInitialMessages(role) {
  return [
    {
      id: 'welcome',
      role: 'assistant',
      content: WELCOME_MESSAGES[role] || WELCOME_MESSAGES.student,
      provider: 'QEC AI',
    },
  ];
}

function getStorageKey(role) {
  return `qec_ai_chat_${role}`;
}

function loadSavedMessages(role) {
  try {
    const raw = sessionStorage.getItem(getStorageKey(role));
    if (!raw) return createInitialMessages(role);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return createInitialMessages(role);
}

function getCurrentPageInfo() {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { pageContext: null, blockId: null };
  }
  const heading = document.querySelector('main h1');
  const text = heading?.innerText?.replace(/\s+/g, ' ').trim();
  const blockMatch = window.location.pathname.match(/\/blocks\/(\d+)/);
  const blockId = blockMatch ? Number(blockMatch[1]) : null;
  return {
    pageContext: text ? text.slice(0, 200) : null,
    blockId: Number.isFinite(blockId) ? blockId : null,
  };
}

async function fallbackBrowserAI(historyMessages, role, pageContext) {
  const systemText = `Sen QEC-School platformasining AI yordamchisisiz (${role}). O'zbek tilida aniq va foydali javob ber.${
    pageContext ? ` Hozirgi sahifa: ${pageContext}.` : ''
  }`;
  const response = await fetch('https://text.pollinations.ai/openai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'openai',
      messages: [
        { role: 'system', content: systemText },
        ...historyMessages.slice(-8),
      ],
    }),
  });
  if (!response.ok) {
    throw new Error("AI xizmati hozircha band. Bir ozdan so'ng qayta urinib ko'ring.");
  }
  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("AI javob bera olmadi. Qayta urinib ko'ring.");
  }
  return { reply: content, provider: 'Pollinations AI' };
}

const AIChatWidget = ({ role = 'teacher' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState(() => loadSavedMessages(role));
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(getStorageKey(role), JSON.stringify(messages.slice(-24)));
    } catch {
      // Ignore storage write errors
    }
  }, [messages, role]);

  useEffect(() => {
    if (!isOpen) return undefined;
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, messages, isSending]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isOpen]);

  const sendMessage = async (rawPrompt, retryMessages = null) => {
    const trimmed = (rawPrompt ?? input).trim();
    if (!trimmed && !retryMessages) return;
    if (isSending) return;

    setErrorText('');
    let nextMessages = retryMessages;
    if (!nextMessages) {
      const userMsg = {
        id: nextMessageId('u'),
        role: 'user',
        content: trimmed,
      };
      nextMessages = [...messages, userMsg];
      setMessages(nextMessages);
      setInput('');
    }

    setIsSending(true);
    const apiHistory = nextMessages
      .filter((m) => m.id !== 'welcome' && (m.role === 'user' || m.role === 'assistant'))
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));
    const { pageContext, blockId } = getCurrentPageInfo();

    try {
      const res = await apiFetch(AI_CHAT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiHistory,
          page_context: pageContext,
          block_id: blockId,
        }),
      });

      let resultData = null;
      if (res.ok) {
        resultData = await res.json();
      } else if (res.status === 503) {
        resultData = await fallbackBrowserAI(apiHistory, role, pageContext);
      } else {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || "So'rovni bajarishda xatolik yuz berdi.");
      }

      const aiMsg = {
        id: nextMessageId('a'),
        role: 'assistant',
        content: resultData.reply,
        provider: resultData.provider || 'AI',
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setErrorText(err.message || "AI bilan bog'lanishda xatolik yuz berdi.");
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    sendMessage();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const handleClear = () => {
    const fresh = createInitialMessages(role);
    setMessages(fresh);
    setErrorText('');
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const hasUserMessages = messages.some((m) => m.role === 'user');
  const prompts = QUICK_PROMPTS[role] || QUICK_PROMPTS.teacher;

  return (
    <>
      {isOpen && (
        <section
          className={`ai-chat-window ${isExpanded ? 'is-expanded' : ''}`}
          role="dialog"
          aria-label="QEC AI Yordamchi"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-indigo-600 to-violet-600 text-white px-4 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
                <i className="fa-solid fa-robot text-base" aria-hidden="true"></i>
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold leading-tight truncate">QEC AI Yordamchi</h3>
                <p className="text-[11px] text-indigo-100 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" aria-hidden="true"></span>
                  <span>Bepul AI • Savol bering</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                className="hidden sm:inline-flex w-8 h-8 rounded-lg items-center justify-center hover:bg-white/15 transition"
                title={isExpanded ? 'Kichiklashtirish' : 'Kengaytirish'}
                aria-label={isExpanded ? 'Kichiklashtirish' : 'Kengaytirish'}
              >
                <i className={`fa-solid ${isExpanded ? 'fa-compress' : 'fa-expand'} text-xs`} aria-hidden="true"></i>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center hover:bg-white/15 transition"
                title="Yangi suhbat"
                aria-label="Yangi suhbat"
              >
                <i className="fa-solid fa-rotate-right text-xs" aria-hidden="true"></i>
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center hover:bg-white/15 transition"
                title="Yopish"
                aria-label="Yopish"
              >
                <i className="fa-solid fa-xmark text-base" aria-hidden="true"></i>
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-gray-50/75 dark:bg-gray-950/60">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-indigo-600 text-white rounded-br-sm shadow-sm whitespace-pre-wrap'
                        : 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 border border-gray-200 dark:border-gray-700 rounded-bl-sm shadow-xs'
                    }`}
                  >
                    {isUser ? (
                      msg.content
                    ) : (
                      <>
                        <div className="ai-chat-markdown">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.content}
                          </ReactMarkdown>
                        </div>
                        {msg.id !== 'welcome' && (
                          <div className="mt-2 pt-1.5 border-t border-gray-100 dark:border-gray-700/70 flex items-center justify-between gap-2 text-[10px] text-gray-400">
                            <span className="truncate">{msg.provider || 'AI'}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition inline-flex items-center gap-1 shrink-0"
                            >
                              <i className={`fa-regular ${copiedId === msg.id ? 'fa-circle-check text-emerald-500' : 'fa-copy'}`} aria-hidden="true"></i>
                              <span>{copiedId === msg.id ? 'Nusxalandi' : 'Nusxalash'}</span>
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {!hasUserMessages && !isSending && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {prompts.map((promptText) => (
                  <button
                    key={promptText}
                    type="button"
                    onClick={() => sendMessage(promptText)}
                    className="text-xs px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 transition text-left"
                  >
                    {promptText}
                  </button>
                ))}
              </div>
            )}

            {isSending && (
              <div className="flex justify-start">
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl rounded-bl-sm px-3.5 py-2.5 shadow-xs flex items-center gap-2">
                  <div className="ai-typing-dots" aria-label="Javob yozilmoqda">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                  <span className="text-xs text-gray-500 dark:text-gray-400">O&apos;ylamoqda...</span>
                </div>
              </div>
            )}

            {errorText && (
              <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-2.5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
                <span>{errorText}</span>
                <button
                  type="button"
                  onClick={() => sendMessage(null, messages)}
                  className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold shrink-0 transition"
                >
                  Qayta urinish
                </button>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 flex items-end gap-2 shrink-0"
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={2000}
              placeholder="Savolingizni yozing..."
              className="flex-1 resize-none max-h-28 px-3.5 py-2.5 bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              aria-label="Yuborish"
              className="w-10 h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white flex items-center justify-center shrink-0 transition"
            >
              <i className="fa-solid fa-paper-plane text-sm" aria-hidden="true"></i>
            </button>
          </form>
        </section>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="ai-fab"
        aria-label={isOpen ? "AI yordamchini yopish" : "AI yordamchini ochish"}
        aria-expanded={isOpen}
        title="AI Yordamchi"
      >
        <i
          className={`fa-solid ${isOpen ? 'fa-xmark text-xl' : 'fa-robot text-xl'}`}
          aria-hidden="true"
        ></i>
        {!isOpen && <span className="ai-fab-status" aria-hidden="true" />}
      </button>
    </>
  );
};

export default AIChatWidget;
