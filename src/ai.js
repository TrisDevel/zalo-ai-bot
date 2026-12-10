/**
 * Multi-provider AI response generator.
 * Supports: gemini, openai (and OpenAI-compatible), ollama, mock.
 */
export async function generateAIReply({ aiConfig, history, userMessage, contextNote, fallbackMessage }) {
  const provider = (aiConfig.provider || 'mock').toLowerCase();
  const systemPrompt = contextNote
    ? `${aiConfig.systemPrompt || ''}\n\n[Hướng dẫn bổ sung cho tin nhắn này]: ${contextNote}`.trim()
    : (aiConfig.systemPrompt || '').trim();

  if (provider === 'mock') {
    return {
      reply: buildMockReply(userMessage, contextNote),
      provider: 'mock',
      model: 'mock-echo',
    };
  }

  try {
    if (provider === 'gemini') {
      if (!aiConfig.apiKey) {
        return {
          reply: `${buildMockReply(userMessage, contextNote)}\n\n(Lưu ý: Bạn chưa nhập Gemini API Key, đang dùng chế độ trả lời thử nghiệm)`,
          provider: 'mock-fallback',
          model: 'no-api-key',
        };
      }
      const reply = await callGemini({ aiConfig, systemPrompt, history, userMessage });
      return { reply, provider: 'gemini', model: aiConfig.model || 'gemini-2.5-flash' };
    }

    if (provider === 'openai') {
      if (!aiConfig.apiKey && (!aiConfig.baseUrl || aiConfig.baseUrl.includes('api.openai.com'))) {
        return {
          reply: `${buildMockReply(userMessage, contextNote)}\n\n(Lưu ý: Bạn chưa nhập OpenAI API Key, đang dùng chế độ trả lời thử nghiệm)`,
          provider: 'mock-fallback',
          model: 'no-api-key',
        };
      }
      const reply = await callOpenAICompatible({ aiConfig, systemPrompt, history, userMessage });
      return { reply, provider: 'openai', model: aiConfig.model || 'gpt-4o-mini' };
    }

    if (provider === 'ollama') {
      const reply = await callOllama({ aiConfig, systemPrompt, history, userMessage });
      return { reply, provider: 'ollama', model: aiConfig.model || 'llama3.1' };
    }

    throw new Error(`Provider không được hỗ trợ: ${provider}`);
  } catch (err) {
    if (fallbackMessage) {
      return {
        reply: fallbackMessage,
        provider,
        model: aiConfig.model || '',
        error: err.message,
      };
    }
    throw err;
  }
}

function buildMockReply(userMessage, contextNote) {
  const note = contextNote ? ` [Đã khớp ngữ cảnh: ${contextNote.slice(0, 60)}...]` : '';
  return `Bot AI (chế độ thử nghiệm) đã nhận tin nhắn: "${userMessage}".${note}`;
}

async function callGemini({ aiConfig, systemPrompt, history, userMessage }) {
  const model = aiConfig.model || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(aiConfig.apiKey)}`;

  const contents = [
    ...history.map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content }],
    })),
    {
      role: 'user',
      parts: [{ text: userMessage }],
    },
  ];

  const body = {
    contents,
    generationConfig: {
      temperature: aiConfig.temperature ?? 0.7,
      maxOutputTokens: aiConfig.maxTokens ?? 600,
    },
  };

  // Disable thinking on Gemini 2.5 models for fast, low-latency chat replies
  if (/gemini-2\.5/i.test(model)) {
    body.generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  if (systemPrompt) {
    body.systemInstruction = { parts: [{ text: systemPrompt }] };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Gemini API lỗi (${res.status}): ${data.error?.message || JSON.stringify(data)}`);
  }

  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
  if (!text) {
    throw new Error('Gemini không trả về nội dung văn bản.');
  }
  return text;
}

async function callOpenAICompatible({ aiConfig, systemPrompt, history, userMessage }) {
  const baseUrl = (aiConfig.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = aiConfig.model || 'gpt-4o-mini';

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  for (const item of history) {
    messages.push({ role: item.role === 'assistant' ? 'assistant' : 'user', content: item.content });
  }
  messages.push({ role: 'user', content: userMessage });

  const headers = { 'Content-Type': 'application/json' };
  if (aiConfig.apiKey) {
    headers.Authorization = `Bearer ${aiConfig.apiKey}`;
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature: aiConfig.temperature ?? 0.7,
      max_tokens: aiConfig.maxTokens ?? 600,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`OpenAI API lỗi (${res.status}): ${data.error?.message || JSON.stringify(data)}`);
  }

  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error('OpenAI API không trả về nội dung.');
  }
  return text;
}

async function callOllama({ aiConfig, systemPrompt, history, userMessage }) {
  const baseUrl = (aiConfig.baseUrl && !aiConfig.baseUrl.includes('api.openai.com')
    ? aiConfig.baseUrl
    : 'http://localhost:11434'
  ).replace(/\/+$/, '');
  const model = aiConfig.model || 'llama3.1';

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  for (const item of history) {
    messages.push({ role: item.role === 'assistant' ? 'assistant' : 'user', content: item.content });
  }
  messages.push({ role: 'user', content: userMessage });

  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      options: {
        temperature: aiConfig.temperature ?? 0.7,
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Ollama lỗi (${res.status}): ${data.error || JSON.stringify(data)}`);
  }

  const text = data.message?.content?.trim();
  if (!text) {
    throw new Error('Ollama không trả về nội dung.');
  }
  return text;
}
