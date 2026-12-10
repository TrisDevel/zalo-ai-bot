import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  useNodesState,
  useEdgesState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Plus,
  Trash2,
  Sparkles,
  Send,
  Radio,
  Save,
  Play,
  CheckCircle2,
  GitBranch,
  X,
  LayoutGrid,
  GripHorizontal,
  FileText,
  RefreshCw,
  Wrench,
  Terminal,
  FlaskConical,
} from 'lucide-react';

const POSITIONS_STORAGE_KEY = 'zalo_bot_flow_positions_v4';

const PROMPT_PRESETS = {
  cskh: `Bạn là nhân viên chăm sóc khách hàng chuyên nghiệp trên Zalo.\nLuôn chào hỏi lịch sự, trả lời ngắn gọn, dễ hiểu bằng tiếng Việt. Nếu không chắc chắn, hãy mời khách để lại số điện thoại để nhân viên hỗ trợ trực tiếp.`,
  sales: `Bạn là chuyên viên tư vấn bán hàng thân thiện trên Zalo.\nHãy hỏi thăm nhu cầu của khách, gợi ý sản phẩm/gói dịch vụ phù hợp nhất và kêu gọi khách chốt đơn hoặc đặt lịch tư vấn.`,
  tech: `Bạn là kỹ sư hỗ trợ kỹ thuật.\nHãy hướng dẫn khách từng bước rõ ràng, đánh số 1-2-3 dễ làm theo, tránh thuật ngữ phức tạp.`,
};

function parseCurlCommand(raw) {
  const input = String(raw || '').replace(/\\\r?\n/g, ' ').trim();
  let method = 'GET';
  let url = '';
  const headers = {};
  let bodyTemplate = '';

  const methodMatch = input.match(/(?:-X|--request)\s+['"]?([A-Za-z]+)['"]?/);
  if (methodMatch) method = methodMatch[1].toUpperCase();

  const urlMatch = input.match(/https?:\/\/[^\s'"]+/);
  if (urlMatch) url = urlMatch[0];

  const headerRegex = /(?:-H|--header)\s+(['"])(.*?)\1/g;
  let hm;
  while ((hm = headerRegex.exec(input)) !== null) {
    const colonIdx = hm[2].indexOf(':');
    if (colonIdx !== -1) {
      const k = hm[2].slice(0, colonIdx).trim();
      const v = hm[2].slice(colonIdx + 1).trim();
      if (k) headers[k] = v;
    }
  }

  const dataMatch = input.match(/(?:-d|--data|--data-raw|--data-binary)\s+(['"])([\s\S]*?)\1/);
  if (dataMatch) {
    bodyTemplate = dataMatch[2];
    if (!methodMatch) method = 'POST';
  }

  return { method, url, headers, bodyTemplate };
}

function loadSavedPositions() {
  try {
    return JSON.parse(localStorage.getItem(POSITIONS_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function savePositions(map) {
  try {
    localStorage.setItem(POSITIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function matchItem(item, text) {
  if (!item.enabled || !item.pattern || !text || !text.trim()) return false;
  const normalized = text.trim().toLowerCase();
  const pattern = item.pattern.trim();
  if (item.matchType === 'exact') return normalized === pattern.toLowerCase();
  if (item.matchType === 'contains') return normalized.includes(pattern.toLowerCase());
  if (item.matchType === 'regex') {
    try {
      return new RegExp(pattern, 'i').test(text);
    } catch {
      return false;
    }
  }
  return false;
}

const handleStyle = {
  width: 9,
  height: 9,
  background: 'var(--accent)',
  border: '2px solid var(--bg-elevated)',
};

function InputNode({ data }) {
  return (
    <div className={`os-panel w-[250px] p-4 ${data.active ? 'os-node-active' : ''}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="os-label">LAYER 01 // INPUT</span>
        <div className="flex items-center gap-1.5">
          <GripHorizontal className="w-3.5 h-3.5 os-muted" />
          <Radio className="w-3.5 h-3.5 os-accent" />
        </div>
      </div>
      <div className="text-sm font-semibold">Tin nhắn đầu vào</div>
      <div className="flex flex-wrap gap-1.5 mt-2.5">
        {['Zalo Bot', 'Radio @bot', 'Simulator'].map((src) => (
          <span
            key={src}
            className="text-[10px] px-1.5 py-0.5 rounded os-muted"
            style={{ border: '1px solid var(--hairline)', backgroundColor: 'var(--bg)' }}
          >
            {src}
          </span>
        ))}
      </div>
      <Handle type="source" position={Position.Right} id="out" style={handleStyle} />
    </div>
  );
}

function RuleNode({ data }) {
  const { rule, index, isLast, isMatched, isSelected, onToggle, onSelect } = data;
  const isDirect = rule.mode === 'direct';
  const activeClass = isMatched
    ? isDirect
      ? 'os-node-direct'
      : 'os-node-active'
    : isSelected
      ? 'os-node-active'
      : '';

  return (
    <div
      onClick={() => onSelect(rule)}
      className={`os-panel w-[300px] p-4 cursor-pointer transition ${activeClass}`}
      style={{ opacity: rule.enabled ? 1 : 0.55 }}
    >
      <Handle type="target" position={Position.Left} id="in" style={handleStyle} />
      <Handle type="target" position={Position.Top} id="top-in" style={handleStyle} />

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="os-label">L2.{index + 1}</span>
            <span
              className="text-[10px] px-1.5 py-0.5 rounded uppercase"
              style={{ border: '1px solid var(--hairline)', color: 'var(--ink-dim)' }}
            >
              {rule.matchType}
            </span>
            <span
              className="text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase"
              style={
                isDirect
                  ? { backgroundColor: 'rgba(74,222,128,0.14)', color: '#4ade80' }
                  : { backgroundColor: 'var(--accent-soft)', color: 'var(--accent-strong)' }
              }
            >
              {isDirect ? 'DIRECT' : 'AI CONTEXT'}
            </span>
          </div>
          <div className="text-sm font-semibold mt-1.5 truncate">{rule.name}</div>
          <div className="text-xs os-accent mt-1 truncate font-mono">match: {rule.pattern}</div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={Boolean(rule.enabled)}
          onClick={(e) => {
            e.stopPropagation();
            onToggle(rule);
          }}
          className="nodrag relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition cursor-pointer mt-0.5"
          style={{ backgroundColor: rule.enabled ? 'var(--accent)' : 'var(--hairline)' }}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
              rule.enabled ? 'translate-x-4' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <div
        className="mt-2.5 pt-2 text-[11px] os-muted truncate"
        style={{ borderTop: '1px solid var(--frame-line)' }}
      >
        {rule.reply}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="match"
        style={{
          ...handleStyle,
          top: isLast ? '36%' : '50%',
          background: isDirect ? '#4ade80' : 'var(--accent)',
        }}
      />
      {isLast ? (
        <Handle
          type="source"
          position={Position.Right}
          id="fallback"
          style={{ ...handleStyle, top: '74%', background: 'var(--ink-dim)' }}
        />
      ) : (
        <Handle
          type="source"
          position={Position.Bottom}
          id="nomatch"
          style={{ ...handleStyle, background: 'var(--ink-dim)' }}
        />
      )}
    </div>
  );
}

function PromptNode({ data }) {
  return (
    <div
      onClick={data.onSelect}
      className={`os-panel w-[290px] p-4 cursor-pointer transition ${
        data.active || data.isSelected ? 'os-node-active' : ''
      }`}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="os-label">LAYER 03A // SYSTEM PROMPT</span>
        <FileText className="w-3.5 h-3.5 os-accent" />
      </div>
      <div className="text-sm font-semibold">Tính cách &amp; Chỉ dẫn AI</div>
      <div
        className="mt-2 text-[11px] os-muted line-clamp-3 whitespace-pre-wrap leading-relaxed p-2 rounded"
        style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--frame-line)' }}
      >
        {data.prompt || '(Chưa nhập System Prompt — bấm để cấu hình)'}
      </div>
      <div className="mt-2 text-[10px] os-accent uppercase tracking-wider">Bấm để chỉnh sửa Prompt →</div>
      <Handle type="source" position={Position.Bottom} id="out" style={handleStyle} />
    </div>
  );
}

function AiNode({ data }) {
  return (
    <div
      onClick={data.onSelect}
      className={`os-panel w-[290px] p-4 cursor-pointer transition ${
        data.active || data.isSelected ? 'os-node-active' : ''
      }`}
    >
      <Handle type="target" position={Position.Left} id="in" style={handleStyle} />
      <Handle type="target" position={Position.Top} id="prompt-in" style={handleStyle} />
      <Handle
        type="target"
        position={Position.Bottom}
        id="tool-in"
        style={{ ...handleStyle, background: '#38bdf8' }}
      />
      <div className="flex items-center justify-between mb-1.5">
        <span className="os-label">LAYER 03B // AI ENGINE</span>
        <Sparkles className="w-3.5 h-3.5 os-accent" />
      </div>
      <div className="text-sm font-semibold truncate">{data.modelLabel}</div>
      <div className="text-xs os-muted mt-1">
        Temp: {data.temperature} · Memory: {data.historyLimit} msgs
      </div>
      {data.contextName && (
        <div
          className="mt-2 text-[11px] px-2 py-1 rounded truncate"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-strong)' }}
        >
          + Context: {data.contextName}
        </div>
      )}
      {data.activeTools?.length > 0 && (
        <div
          className="mt-1.5 text-[11px] px-2 py-1 rounded truncate"
          style={{ backgroundColor: 'rgba(56,189,248,0.14)', color: '#38bdf8' }}
        >
          + Tool: {data.activeTools.join(', ')}
        </div>
      )}
      <div className="mt-2 text-[10px] os-accent uppercase tracking-wider">Bấm để chỉnh Model / Tham số →</div>
      <Handle type="source" position={Position.Right} id="out" style={handleStyle} />
    </div>
  );
}

function ToolNode({ data }) {
  const { tool, index, isMatched, isSelected, onToggle, onSelect } = data;
  return (
    <div
      onClick={() => onSelect(tool)}
      className={`os-panel w-[290px] p-4 cursor-pointer transition ${
        isMatched || isSelected ? 'os-node-tool' : ''
      }`}
      style={{ opacity: tool.enabled ? 1 : 0.55 }}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="in"
        style={{ ...handleStyle, background: '#38bdf8' }}
      />
      <Handle
        type="source"
        position={Position.Top}
        id="out"
        style={{ ...handleStyle, background: '#38bdf8' }}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right-out"
        style={{ ...handleStyle, background: '#38bdf8' }}
      />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Wrench className="w-3 h-3" style={{ color: '#38bdf8' }} />
            <span className="os-label">TOOL T{index + 1}</span>
            <span
              className="text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase"
              style={{ backgroundColor: 'rgba(56,189,248,0.14)', color: '#38bdf8' }}
            >
              {tool.method || 'GET'}
            </span>
          </div>
          <div className="text-sm font-semibold mt-1.5 truncate">{tool.name}</div>
          <div className="text-[11px] mt-1 truncate font-mono" style={{ color: '#38bdf8' }}>
            if: {tool.pattern}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={Boolean(tool.enabled)}
          onClick={(e) => {
            e.stopPropagation();
            onToggle(tool);
          }}
          className="nodrag relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition cursor-pointer mt-0.5"
          style={{ backgroundColor: tool.enabled ? '#38bdf8' : 'var(--hairline)' }}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
              tool.enabled ? 'translate-x-4' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <div
        className="mt-2 pt-2 text-[10px] os-muted truncate font-mono"
        style={{ borderTop: '1px solid var(--frame-line)' }}
      >
        {tool.url}
      </div>
    </div>
  );
}

function OutputNode({ data }) {
  return (
    <div
      className={`os-panel w-[240px] p-4 ${
        data.direct ? 'os-node-direct' : data.active ? 'os-node-active' : ''
      }`}
    >
      <Handle type="target" position={Position.Left} id="in" style={handleStyle} />
      <div className="flex items-center justify-between mb-1.5">
        <span className="os-label">LAYER 04 // OUTPUT</span>
        <Send className="w-3.5 h-3.5 os-accent" />
      </div>
      <div className="text-sm font-semibold flex items-center gap-2">
        <span>Phản hồi người dùng</span>
        {data.active && (
          <CheckCircle2
            className="w-4 h-4 shrink-0"
            style={{ color: data.direct ? '#4ade80' : 'var(--accent-strong)' }}
          />
        )}
      </div>
      <div className="text-xs os-muted mt-1">Zalo Bot / Radio Room / Simulator</div>
    </div>
  );
}

const nodeTypes = {
  inputNode: InputNode,
  ruleNode: RuleNode,
  promptNode: PromptNode,
  aiNode: AiNode,
  toolNode: ToolNode,
  outputNode: OutputNode,
};

const EMPTY_RULE_FORM = {
  id: null,
  name: '',
  matchType: 'contains',
  pattern: '',
  mode: 'direct',
  reply: '',
  enabled: true,
};

const EMPTY_TOOL_FORM = {
  id: null,
  name: '',
  description: '',
  matchType: 'regex',
  pattern: '',
  method: 'GET',
  url: '',
  headersText: '{}',
  bodyTemplate: '',
  responsePath: '',
  enabled: true,
};

export default function RulesTab({
  rules,
  tools = [],
  config,
  api,
  onReload,
  onReloadTools,
  onConfigSaved,
  showToast,
}) {
  // inspectorMode: null | 'rule' | 'tool' | 'prompt' | 'ai'
  const [inspectorMode, setInspectorMode] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [ruleForm, setRuleForm] = useState(EMPTY_RULE_FORM);
  const [toolForm, setToolForm] = useState(EMPTY_TOOL_FORM);
  const [curlInput, setCurlInput] = useState('');
  const [toolTestOutput, setToolTestOutput] = useState('');
  const [testingTool, setTestingTool] = useState(false);

  const [promptDraft, setPromptDraft] = useState('');
  const [aiForm, setAiForm] = useState({
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    temperature: 0.7,
    historyLimit: 10,
    fallbackMessage: '',
  });
  const [modelsList, setModelsList] = useState([]);
  const [loadingModels, setLoadingModels] = useState(false);

  const [saving, setSaving] = useState(false);
  const [traceText, setTraceText] = useState('');
  const [positions, setPositions] = useState(() => loadSavedPositions());
  const [rfInstance, setRfInstance] = useState(null);
  const [selectedCustomEdgeId, setSelectedCustomEdgeId] = useState(null);

  const customEdges = useMemo(
    () => (Array.isArray(config?.flowEdges) ? config.flowEdges : []),
    [config]
  );

  useEffect(() => {
    if (!config?.ai) return;
    setPromptDraft(config.ai.systemPrompt || '');
    setAiForm({
      provider: config.ai.provider || 'gemini',
      model: config.ai.model || '',
      temperature: config.ai.temperature ?? 0.7,
      historyLimit: config.ai.historyLimit ?? 10,
      fallbackMessage: config.messages?.fallbackMessage || '',
    });
  }, [config]);

  const matchedRule = useMemo(
    () => rules.find((r) => matchItem(r, traceText)) || null,
    [rules, traceText]
  );
  const wiredToolsForRule = useMemo(() => {
    if (!matchedRule) return [];
    const targets = new Set(
      customEdges.filter((e) => e.source === matchedRule.id).map((e) => e.target)
    );
    return tools.filter((t) => t.enabled && targets.has(t.id));
  }, [matchedRule, customEdges, tools]);

  const matchedTools = useMemo(() => {
    if (matchedRule?.mode === 'direct' && wiredToolsForRule.length === 0) return [];
    const byPattern = tools.filter((t) => matchItem(t, traceText));
    const map = new Map();
    for (const t of [...wiredToolsForRule, ...byPattern]) map.set(t.id, t);
    return [...map.values()];
  }, [tools, traceText, matchedRule, wiredToolsForRule]);

  const hasTrace = traceText.trim().length > 0;
  const routesDirect = hasTrace && matchedRule && matchedRule.mode === 'direct' && wiredToolsForRule.length === 0;
  const routesToAi = hasTrace && !routesDirect;

  const openCreateRule = useCallback(() => {
    setSelectedId(null);
    setRuleForm(EMPTY_RULE_FORM);
    setInspectorMode('rule');
  }, []);

  const openEditRule = useCallback((rule) => {
    setSelectedId(rule.id);
    setRuleForm({
      id: rule.id,
      name: rule.name,
      matchType: rule.matchType,
      pattern: rule.pattern,
      mode: rule.mode,
      reply: rule.reply,
      enabled: Boolean(rule.enabled),
    });
    setInspectorMode('rule');
  }, []);

  const openCreateTool = useCallback(() => {
    setSelectedId(null);
    setToolForm(EMPTY_TOOL_FORM);
    setCurlInput('');
    setToolTestOutput('');
    setInspectorMode('tool');
  }, []);

  const openEditTool = useCallback((tool) => {
    setSelectedId(tool.id);
    setToolForm({
      id: tool.id,
      name: tool.name,
      description: tool.description || '',
      matchType: tool.matchType || 'regex',
      pattern: tool.pattern || '',
      method: tool.method || 'GET',
      url: tool.url || '',
      headersText: JSON.stringify(tool.headers || {}, null, 2),
      bodyTemplate: tool.bodyTemplate || '',
      responsePath: tool.responsePath || '',
      enabled: Boolean(tool.enabled),
    });
    setCurlInput('');
    setToolTestOutput('');
    setInspectorMode('tool');
  }, []);

  const openPromptEditor = useCallback(() => {
    setSelectedId('prompt');
    setInspectorMode('prompt');
  }, []);

  const openAiEditor = useCallback(() => {
    setSelectedId('ai');
    setInspectorMode('ai');
  }, []);

  const handleToggleRule = useCallback(
    async (rule) => {
      await api(`/api/rules/${rule.id}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled: !rule.enabled }),
      });
      if (ruleForm.id === rule.id) {
        setRuleForm((prev) => ({ ...prev, enabled: !rule.enabled }));
      }
      showToast(rule.enabled ? 'Đã tắt Node Rule' : 'Đã bật Node Rule');
      onReload();
    },
    [api, ruleForm.id, onReload, showToast]
  );

  const handleToggleTool = useCallback(
    async (tool) => {
      await api(`/api/tools/${tool.id}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled: !tool.enabled }),
      });
      if (toolForm.id === tool.id) {
        setToolForm((prev) => ({ ...prev, enabled: !tool.enabled }));
      }
      showToast(tool.enabled ? 'Đã tắt Tool API' : 'Đã bật Tool API');
      if (onReloadTools) onReloadTools();
    },
    [api, toolForm.id, onReloadTools, showToast]
  );

  const computedGraph = useMemo(() => {
    const ruleGapY = 200;
    const baseY = 260;

    const getPos = (id, fallback) => positions[id] || fallback;

    const nodes = [
      {
        id: 'input',
        type: 'inputNode',
        position: getPos('input', { x: 20, y: baseY + 12 }),
        data: { active: hasTrace },
      },
      ...rules.map((r, idx) => ({
        id: r.id,
        type: 'ruleNode',
        position: getPos(r.id, { x: 370, y: baseY + idx * ruleGapY }),
        data: {
          rule: r,
          index: idx,
          isLast: idx === rules.length - 1,
          isMatched: matchedRule?.id === r.id,
          isSelected: selectedId === r.id,
          onToggle: handleToggleRule,
          onSelect: openEditRule,
        },
      })),
      {
        id: 'prompt',
        type: 'promptNode',
        position: getPos('prompt', { x: 800, y: 20 }),
        data: {
          active: routesToAi,
          isSelected: selectedId === 'prompt',
          prompt: config?.ai?.systemPrompt || '',
          onSelect: openPromptEditor,
        },
      },
      {
        id: 'ai',
        type: 'aiNode',
        position: getPos('ai', { x: 800, y: baseY + 10 }),
        data: {
          active: routesToAi,
          isSelected: selectedId === 'ai',
          modelLabel: config?.ai?.provider
            ? `${config.ai.provider.toUpperCase()} · ${config.ai.model || 'default'}`
            : 'AI Model',
          temperature: config?.ai?.temperature ?? 0.7,
          historyLimit: config?.ai?.historyLimit ?? 10,
          contextName: hasTrace && matchedRule?.mode === 'context' ? matchedRule.name : null,
          activeTools: matchedTools.map((t) => t.name),
          onSelect: openAiEditor,
        },
      },
      ...tools.map((t, idx) => ({
        id: t.id,
        type: 'toolNode',
        position: getPos(t.id, { x: 800 + idx * 320, y: baseY + 250 }),
        data: {
          tool: t,
          index: idx,
          isMatched: matchedTools.some((mt) => mt.id === t.id),
          isSelected: selectedId === t.id,
          onToggle: handleToggleTool,
          onSelect: openEditTool,
        },
      })),
      {
        id: 'output',
        type: 'outputNode',
        position: getPos('output', { x: 1210, y: baseY + 12 }),
        data: {
          active: hasTrace,
          direct: routesDirect,
        },
      },
    ];

    const makeEdge = (id, source, target, { sourceHandle, targetHandle, label, active, color }) => ({
      id,
      type: 'smoothstep',
      source,
      target,
      sourceHandle,
      targetHandle,
      label,
      animated: true,
      pathOptions: { borderRadius: 14, offset: 28 },
      style: {
        stroke: active ? color : 'var(--hairline)',
        strokeWidth: active ? 2.4 : 1.75,
        strokeDasharray: '6 5',
      },
      labelStyle: {
        fill: active ? color : 'var(--ink-dim)',
        fontWeight: 600,
        fontSize: 10,
      },
      labelBgStyle: {
        fill: 'var(--bg-elevated)',
        stroke: active ? color : 'var(--hairline)',
        strokeWidth: 1,
      },
      labelBgPadding: [7, 4],
      labelBgBorderRadius: 4,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 16,
        height: 16,
        color: active ? color : 'var(--ink-dim)',
      },
    });

    const edges = [
      makeEdge('e-prompt-ai', 'prompt', 'ai', {
        sourceHandle: 'out',
        targetHandle: 'prompt-in',
        label: 'SYSTEM PROMPT',
        active: routesToAi || selectedId === 'prompt',
        color: 'var(--accent)',
      }),
    ];

    for (const t of tools) {
      const isToolActive = matchedTools.some((mt) => mt.id === t.id) || selectedId === t.id;
      edges.push(
        makeEdge(`e-tool-${t.id}`, t.id, 'ai', {
          sourceHandle: 'out',
          targetHandle: 'tool-in',
          label: `TOOL (${t.method || 'GET'})`,
          active: isToolActive,
          color: '#38bdf8',
        })
      );
    }

    if (rules.length === 0) {
      edges.push(
        makeEdge('e-in-ai', 'input', 'ai', {
          sourceHandle: 'out',
          targetHandle: 'in',
          label: 'INCOMING',
          active: hasTrace,
          color: 'var(--accent)',
        })
      );
    } else {
      edges.push(
        makeEdge('e-in-r0', 'input', rules[0].id, {
          sourceHandle: 'out',
          targetHandle: 'in',
          label: 'INCOMING',
          active: hasTrace,
          color: 'var(--accent)',
        })
      );

      rules.forEach((r, idx) => {
        const isMatched = matchedRule?.id === r.id;
        const isDirect = r.mode === 'direct';
        const hasCustomOut = customEdges.some((ce) => ce.source === r.id);

        if (!hasCustomOut) {
          if (isDirect) {
            edges.push(
              makeEdge(`e-match-${r.id}`, r.id, 'output', {
                sourceHandle: 'match',
                targetHandle: 'in',
                label: 'DIRECT',
                active: isMatched,
                color: '#4ade80',
              })
            );
          } else {
            edges.push(
              makeEdge(`e-match-${r.id}`, r.id, 'ai', {
                sourceHandle: 'match',
                targetHandle: 'in',
                label: 'CONTEXT',
                active: isMatched,
                color: 'var(--accent)',
              })
            );
          }
        }

        if (idx < rules.length - 1) {
          const passedThrough =
            hasTrace && (!matchedRule || rules.findIndex((x) => x.id === matchedRule.id) > idx);
          edges.push(
            makeEdge(`e-next-${r.id}`, r.id, rules[idx + 1].id, {
              sourceHandle: 'nomatch',
              targetHandle: 'top-in',
              label: 'NO MATCH',
              active: passedThrough,
              color: 'var(--ink-dim)',
            })
          );
        } else {
          edges.push(
            makeEdge(`e-fallback-${r.id}`, r.id, 'ai', {
              sourceHandle: 'fallback',
              targetHandle: 'in',
              label: 'FALLBACK',
              active: hasTrace && !matchedRule,
              color: 'var(--accent)',
            })
          );
        }
      });
    }

    edges.push(
      makeEdge('e-ai-out', 'ai', 'output', {
        sourceHandle: 'out',
        targetHandle: 'in',
        label: 'RESPONSE',
        active: routesToAi,
        color: 'var(--accent)',
      })
    );

    // Append user-created custom edges
    for (const ce of customEdges) {
      const isSelected = selectedCustomEdgeId === ce.id;
      const isActive = isSelected || (hasTrace && matchedRule?.id === ce.source);
      edges.push({
        ...makeEdge(ce.id, ce.source, ce.target, {
          sourceHandle: ce.sourceHandle || undefined,
          targetHandle: ce.targetHandle || undefined,
          label: isSelected ? 'CUSTOM (CHỌN)' : 'CUSTOM LINK',
          active: true,
          color: isSelected ? '#f87171' : '#38bdf8',
        }),
        data: { isCustom: true },
        style: {
          stroke: isSelected ? '#f87171' : '#38bdf8',
          strokeWidth: isActive ? 2.8 : 2.1,
          strokeDasharray: '6 5',
        },
      });
    }

    return { nodes, edges };
  }, [
    rules,
    tools,
    customEdges,
    selectedCustomEdgeId,
    positions,
    hasTrace,
    matchedRule,
    matchedTools,
    selectedId,
    handleToggleRule,
    handleToggleTool,
    openEditRule,
    openEditTool,
    openPromptEditor,
    openAiEditor,
    config,
    routesToAi,
    routesDirect,
  ]);

  const [nodes, setNodes, onNodesChange] = useNodesState(computedGraph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(computedGraph.edges);

  useEffect(() => {
    setNodes(computedGraph.nodes);
    setEdges(computedGraph.edges);
  }, [computedGraph, setNodes, setEdges]);

  const handleNodeDragStop = useCallback((_, node) => {
    setPositions((prev) => {
      const next = { ...prev, [node.id]: node.position };
      savePositions(next);
      return next;
    });
  }, []);

  const persistCustomEdges = useCallback(
    async (nextEdges, toastMsg) => {
      try {
        await api('/api/config', {
          method: 'POST',
          body: JSON.stringify({ flowEdges: nextEdges }),
        });
        if (onConfigSaved) await onConfigSaved();
        if (toastMsg) showToast(toastMsg);
      } catch (err) {
        showToast(`Lỗi lưu dây nối: ${err.message}`, 'error');
      }
    },
    [api, onConfigSaved, showToast]
  );

  const handleConnect = useCallback(
    async (connection) => {
      if (!connection.source || !connection.target || connection.source === connection.target) return;
      const exists = customEdges.some(
        (e) =>
          e.source === connection.source &&
          e.target === connection.target &&
          (e.sourceHandle || null) === (connection.sourceHandle || null) &&
          (e.targetHandle || null) === (connection.targetHandle || null)
      );
      if (exists) {
        showToast('Dây nối này đã tồn tại!');
        return;
      }
      const newEdge = {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle || null,
        targetHandle: connection.targetHandle || null,
      };
      await persistCustomEdges([...customEdges, newEdge], 'Đã nối dây thành công!');
    },
    [customEdges, persistCustomEdges, showToast]
  );

  const handleDeleteCustomEdge = useCallback(
    async (edgeId) => {
      const next = customEdges.filter((e) => e.id !== edgeId);
      setSelectedCustomEdgeId(null);
      await persistCustomEdges(next, 'Đã gỡ dây nối!');
    },
    [customEdges, persistCustomEdges]
  );

  const handleResetLayout = () => {
    setPositions({});
    savePositions({});
    showToast('Đã sắp xếp lại sơ đồ!');
    setTimeout(() => rfInstance?.fitView({ padding: 0.16, duration: 300 }), 50);
  };

  const handleSaveRule = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (ruleForm.id) {
        await api(`/api/rules/${ruleForm.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: ruleForm.name,
            matchType: ruleForm.matchType,
            pattern: ruleForm.pattern,
            mode: ruleForm.mode,
            reply: ruleForm.reply,
            enabled: ruleForm.enabled,
          }),
        });
        showToast('Đã cập nhật Node Rule!');
      } else {
        const res = await api('/api/rules', {
          method: 'POST',
          body: JSON.stringify({
            name: ruleForm.name,
            matchType: ruleForm.matchType,
            pattern: ruleForm.pattern,
            mode: ruleForm.mode,
            reply: ruleForm.reply,
            enabled: ruleForm.enabled,
          }),
        });
        if (res.rule) {
          setSelectedId(res.rule.id);
          setRuleForm(res.rule);
        }
        showToast('Đã thêm Node Rule mới!');
      }
      await onReload();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRule = async (id) => {
    await api(`/api/rules/${id}`, { method: 'DELETE' });
    setSelectedId(null);
    setRuleForm(EMPTY_RULE_FORM);
    setInspectorMode(null);
    showToast('Đã xóa Node Rule');
    onReload();
  };

  const handleParseCurl = () => {
    if (!curlInput.trim()) return;
    const parsed = parseCurlCommand(curlInput);
    setToolForm((prev) => ({
      ...prev,
      method: parsed.method || prev.method,
      url: parsed.url || prev.url,
      headersText: JSON.stringify(parsed.headers || {}, null, 2),
      bodyTemplate: parsed.bodyTemplate || prev.bodyTemplate,
    }));
    showToast('Đã phân tích lệnh cURL vào form!');
  };

  const handleSaveTool = async (e) => {
    e.preventDefault();
    let parsedHeaders = {};
    try {
      parsedHeaders = toolForm.headersText.trim() ? JSON.parse(toolForm.headersText) : {};
    } catch {
      showToast('Headers phải là JSON hợp lệ (VD: {"Accept":"application/json"})', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: toolForm.name,
        description: toolForm.description,
        matchType: toolForm.matchType,
        pattern: toolForm.pattern,
        method: toolForm.method,
        url: toolForm.url,
        headers: parsedHeaders,
        bodyTemplate: toolForm.bodyTemplate,
        responsePath: toolForm.responsePath,
        enabled: toolForm.enabled,
      };
      if (toolForm.id) {
        await api(`/api/tools/${toolForm.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Đã cập nhật Tool API!');
      } else {
        const res = await api('/api/tools', { method: 'POST', body: JSON.stringify(payload) });
        if (res.tool) {
          setSelectedId(res.tool.id);
          setToolForm({
            ...res.tool,
            headersText: JSON.stringify(res.tool.headers || {}, null, 2),
          });
        }
        showToast('Đã thêm Tool API mới!');
      }
      if (onReloadTools) await onReloadTools();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTool = async (id) => {
    await api(`/api/tools/${id}`, { method: 'DELETE' });
    setSelectedId(null);
    setToolForm(EMPTY_TOOL_FORM);
    setInspectorMode(null);
    showToast('Đã xóa Tool API');
    if (onReloadTools) onReloadTools();
  };

  const handleTestTool = async () => {
    let parsedHeaders = {};
    try {
      parsedHeaders = toolForm.headersText.trim() ? JSON.parse(toolForm.headersText) : {};
    } catch {
      showToast('Headers JSON không hợp lệ', 'error');
      return;
    }
    setTestingTool(true);
    setToolTestOutput('Đang gọi API...');
    try {
      const res = await api('/api/tools/test', {
        method: 'POST',
        body: JSON.stringify({
          name: toolForm.name || 'Test Tool',
          method: toolForm.method,
          url: toolForm.url,
          headers: parsedHeaders,
          bodyTemplate: toolForm.bodyTemplate,
          responsePath: toolForm.responsePath,
          sampleMessage: traceText || 'thời tiết hôm nay',
        }),
      });
      const r = res.result;
      setToolTestOutput(
        r.ok
          ? `OK (${r.status} · ${r.latencyMs}ms)\n${r.text}`
          : `LỖI (${r.latencyMs}ms): ${r.error}`
      );
    } catch (err) {
      setToolTestOutput(`Lỗi: ${err.message}`);
    } finally {
      setTestingTool(false);
    }
  };

  const handleSavePrompt = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/config', {
        method: 'POST',
        body: JSON.stringify({ ai: { systemPrompt: promptDraft } }),
      });
      if (onConfigSaved) await onConfigSaved();
      showToast('Đã lưu System Prompt!');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAi = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/config', {
        method: 'POST',
        body: JSON.stringify({
          ai: {
            provider: aiForm.provider,
            model: aiForm.model,
            temperature: Number(aiForm.temperature),
            historyLimit: Number(aiForm.historyLimit),
          },
          messages: { fallbackMessage: aiForm.fallbackMessage },
        }),
      });
      if (onConfigSaved) await onConfigSaved();
      showToast('Đã lưu cấu hình AI Engine!');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadModels = async () => {
    setLoadingModels(true);
    try {
      const data = await api('/api/ai/models');
      setModelsList(data.models || []);
      showToast(`Đã tải ${data.models?.length || 0} model!`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoadingModels(false);
    }
  };

  const closeDrawer = () => {
    setInspectorMode(null);
    setSelectedId(null);
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="os-panel p-3.5 flex flex-col xl:flex-row xl:items-center gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <Play className="w-4 h-4 os-accent" />
          <span className="os-label">FLOW TRACER</span>
        </div>
        <input
          type="text"
          value={traceText}
          onChange={(e) => setTraceText(e.target.value)}
          placeholder="Gõ thử tin nhắn để mô phỏng luồng (VD: thời tiết hôm nay, ăn trưa, /hotline...)"
          className="os-input flex-1 px-3 py-1.5 text-xs"
        />
        {hasTrace && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {matchedTools.length > 0 && (
              <span
                className="rounded px-2 py-1 text-[11px] font-semibold"
                style={{ backgroundColor: 'rgba(56,189,248,0.14)', color: '#38bdf8' }}
              >
                TOOL → {matchedTools.map((t) => t.name).join(', ')}
              </span>
            )}
            <span
              className="rounded px-2 py-1 text-[11px] font-semibold"
              style={
                routesDirect
                  ? { backgroundColor: 'rgba(74,222,128,0.14)', color: '#4ade80' }
                  : matchedRule
                    ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent-strong)' }
                    : { border: '1px solid var(--hairline)', color: 'var(--ink-dim)' }
              }
            >
              {routesDirect
                ? `DIRECT → ${matchedRule.name}`
                : matchedRule
                  ? `CONTEXT → ${matchedRule.name} → AI`
                  : 'AI ENGINE'}
            </span>
            <button type="button" onClick={() => setTraceText('')} className="os-btn p-1">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {selectedCustomEdgeId && (
            <button
              type="button"
              onClick={() => handleDeleteCustomEdge(selectedCustomEdgeId)}
              className="os-btn-danger inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Gỡ dây đã chọn
            </button>
          )}
          <button
            type="button"
            onClick={openPromptEditor}
            className="os-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <FileText className="w-3.5 h-3.5 os-accent" />
            Prompt
          </button>
          <button
            type="button"
            onClick={handleResetLayout}
            className="os-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Sắp xếp
          </button>
          <button
            type="button"
            onClick={openCreateTool}
            className="os-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
            style={{ borderColor: '#38bdf8', color: '#38bdf8' }}
          >
            <Wrench className="w-3.5 h-3.5" />
            + Tool API
          </button>
          <button
            type="button"
            onClick={openCreateRule}
            className="os-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider"
          >
            <Plus className="w-3.5 h-3.5" />
            + Rule
          </button>
        </div>
      </div>

      {/* Full-Width Interactive Draggable Canvas */}
      <div
        className="relative rounded-md overflow-hidden"
        style={{
          height: 'calc(100vh - 235px)',
          minHeight: '600px',
          border: '1px solid var(--hairline)',
          backgroundColor: 'var(--bg)',
        }}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStop={handleNodeDragStop}
          onConnect={handleConnect}
          onEdgeClick={(_, edge) => {
            if (edge.data?.isCustom) {
              setSelectedCustomEdgeId((prev) => (prev === edge.id ? null : edge.id));
            } else {
              setSelectedCustomEdgeId(null);
            }
          }}
          onPaneClick={() => setSelectedCustomEdgeId(null)}
          onInit={setRfInstance}
          fitView
          fitViewOptions={{ padding: 0.16 }}
          minZoom={0.35}
          maxZoom={1.6}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={20} size={1.2} color="var(--hairline)" />
          <Controls showInteractive={false} />
          <MiniMap
            nodeColor={(n) => {
              if (n.type === 'toolNode') return '#38bdf8';
              if (n.type === 'ruleNode' || n.type === 'promptNode') return 'var(--accent)';
              return 'var(--ink-dim)';
            }}
            maskColor="rgba(0, 0, 0, 0.12)"
          />
        </ReactFlow>

        <div
          className="absolute bottom-3 left-14 z-10 px-2.5 py-1 rounded text-[11px] os-muted pointer-events-none"
          style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--frame-line)' }}
        >
          Kéo thả tự do · Bấm vào Rule / Tool API / System Prompt / AI Engine để cấu hình trực tiếp
        </div>

        {/* Slide-over Inspector Drawer */}
        {inspectorMode && (
          <div className="absolute top-3 right-3 bottom-3 z-20 w-full max-w-md os-panel p-5 overflow-y-auto shadow-2xl">
            <div
              className="flex items-center justify-between pb-3.5 mb-4"
              style={{ borderBottom: '1px solid var(--hairline)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                {inspectorMode === 'tool' ? (
                  <Wrench className="w-4 h-4 shrink-0" style={{ color: '#38bdf8' }} />
                ) : inspectorMode === 'prompt' ? (
                  <FileText className="w-4 h-4 os-accent shrink-0" />
                ) : inspectorMode === 'ai' ? (
                  <Sparkles className="w-4 h-4 os-accent shrink-0" />
                ) : (
                  <GitBranch className="w-4 h-4 os-accent shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="os-label">
                    {inspectorMode === 'tool'
                      ? 'TOOL CALLING // HTTP API'
                      : inspectorMode === 'prompt'
                        ? 'SYSTEM PROMPT INSPECTOR'
                        : inspectorMode === 'ai'
                          ? 'AI ENGINE INSPECTOR'
                          : 'RULE NODE INSPECTOR'}
                  </div>
                  <h2 className="text-sm font-semibold truncate">
                    {inspectorMode === 'tool'
                      ? toolForm.id
                        ? toolForm.name
                        : 'Tạo Tool API mới'
                      : inspectorMode === 'prompt'
                        ? 'Tính cách & Chỉ dẫn AI'
                        : inspectorMode === 'ai'
                          ? 'Cấu hình Model & Tham số'
                          : ruleForm.id
                            ? ruleForm.name
                            : 'Tạo Node Rule mới'}
                  </h2>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {inspectorMode === 'rule' && ruleForm.id && (
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(ruleForm.id)}
                    className="os-btn-danger inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa
                  </button>
                )}
                {inspectorMode === 'tool' && toolForm.id && (
                  <button
                    type="button"
                    onClick={() => handleDeleteTool(toolForm.id)}
                    className="os-btn-danger inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa
                  </button>
                )}
                <button type="button" onClick={closeDrawer} className="os-btn p-1.5">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* MODE 1: RULE EDITOR */}
            {inspectorMode === 'rule' && (
              <form onSubmit={handleSaveRule} className="space-y-4">
                <div>
                  <label className="os-label block mb-1.5">Tên Node Rule</label>
                  <input
                    type="text"
                    value={ruleForm.name}
                    onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
                    placeholder="VD: Gợi ý ăn trưa quanh Viettel 285 CMT8"
                    required
                    className="os-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="os-label block mb-1.5">Kiểu khớp</label>
                    <select
                      value={ruleForm.matchType}
                      onChange={(e) => setRuleForm({ ...ruleForm, matchType: e.target.value })}
                      className="os-input w-full px-3 py-2 text-xs"
                    >
                      <option value="contains">contains</option>
                      <option value="exact">exact</option>
                      <option value="regex">regex</option>
                    </select>
                  </div>
                  <div>
                    <label className="os-label block mb-1.5">Rẽ nhánh (Mode)</label>
                    <select
                      value={ruleForm.mode}
                      onChange={(e) => setRuleForm({ ...ruleForm, mode: e.target.value })}
                      className="os-input w-full px-3 py-2 text-xs"
                    >
                      <option value="direct">DIRECT → Output</option>
                      <option value="context">CONTEXT → AI Layer</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="os-label block mb-1.5">Từ khóa / Pattern</label>
                  <input
                    type="text"
                    value={ruleForm.pattern}
                    onChange={(e) => setRuleForm({ ...ruleForm, pattern: e.target.value })}
                    placeholder="VD: (antrua|ăn trưa|ăn gì)"
                    required
                    className="os-input w-full px-3 py-2 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="os-label block mb-1.5">
                    {ruleForm.mode === 'direct' ? 'Câu trả lời thẳng' : 'Ngữ cảnh bơm vào AI Layer'}
                  </label>
                  <textarea
                    rows={7}
                    value={ruleForm.reply}
                    onChange={(e) => setRuleForm({ ...ruleForm, reply: e.target.value })}
                    placeholder="Nhập câu trả lời hoặc danh sách kiến thức cho AI..."
                    required
                    className="os-input w-full px-3 py-2 text-xs leading-relaxed"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ruleForm.enabled}
                      onChange={(e) => setRuleForm({ ...ruleForm, enabled: e.target.checked })}
                    />
                    <span>Kích hoạt Node này</span>
                  </label>
                  <button
                    type="submit"
                    disabled={saving}
                    className="os-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold uppercase tracking-wider disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Đang lưu...' : ruleForm.id ? 'Lưu thay đổi' : 'Tạo Node'}
                  </button>
                </div>
              </form>
            )}

            {/* MODE 2: TOOL API / cURL EDITOR */}
            {inspectorMode === 'tool' && (
              <form onSubmit={handleSaveTool} className="space-y-3.5">
                {/* Paste cURL importer */}
                <div className="os-subpanel p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="os-label inline-flex items-center gap-1">
                      <Terminal className="w-3 h-3" /> Dán lệnh cURL tự điền
                    </span>
                    <button
                      type="button"
                      onClick={handleParseCurl}
                      className="os-btn px-2 py-0.5 text-[11px]"
                    >
                      Phân tích cURL
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={curlInput}
                    onChange={(e) => setCurlInput(e.target.value)}
                    placeholder='curl -X GET "https://api.open-meteo.com/v1/forecast?..." -H "Accept: application/json"'
                    className="os-input w-full px-2.5 py-1.5 text-[11px] font-mono"
                  />
                </div>

                <div>
                  <label className="os-label block mb-1">Tên Tool API</label>
                  <input
                    type="text"
                    value={toolForm.name}
                    onChange={(e) => setToolForm({ ...toolForm, name: e.target.value })}
                    placeholder="VD: Thời tiết TP.HCM (Open-Meteo)"
                    required
                    className="os-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="os-label block mb-1">Kiểu kích hoạt</label>
                    <select
                      value={toolForm.matchType}
                      onChange={(e) => setToolForm({ ...toolForm, matchType: e.target.value })}
                      className="os-input w-full px-3 py-2 text-xs"
                    >
                      <option value="regex">regex</option>
                      <option value="contains">contains</option>
                      <option value="exact">exact</option>
                    </select>
                  </div>
                  <div>
                    <label className="os-label block mb-1">HTTP Method</label>
                    <select
                      value={toolForm.method}
                      onChange={(e) => setToolForm({ ...toolForm, method: e.target.value })}
                      className="os-input w-full px-3 py-2 text-xs"
                    >
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                      <option value="PUT">PUT</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="os-label block mb-1">Từ khóa kích hoạt Tool (Pattern)</label>
                  <input
                    type="text"
                    value={toolForm.pattern}
                    onChange={(e) => setToolForm({ ...toolForm, pattern: e.target.value })}
                    placeholder="(thời tiết|nhiệt độ|mưa|nắng|weather)"
                    required
                    className="os-input w-full px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="os-label block mb-1">API URL (hỗ trợ biến {'{{message}}'})</label>
                  <input
                    type="text"
                    value={toolForm.url}
                    onChange={(e) => setToolForm({ ...toolForm, url: e.target.value })}
                    placeholder="https://api.open-meteo.com/v1/forecast?..."
                    required
                    className="os-input w-full px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="os-label block mb-1">Trích xuất JSON path (tùy chọn)</label>
                    <input
                      type="text"
                      value={toolForm.responsePath}
                      onChange={(e) => setToolForm({ ...toolForm, responsePath: e.target.value })}
                      placeholder="VD: current hoặc data.items"
                      className="os-input w-full px-3 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="os-label block mb-1">Headers (JSON)</label>
                    <input
                      type="text"
                      value={toolForm.headersText}
                      onChange={(e) => setToolForm({ ...toolForm, headersText: e.target.value })}
                      placeholder='{"Accept":"application/json"}'
                      className="os-input w-full px-3 py-1.5 text-xs font-mono"
                    />
                  </div>
                </div>

                {toolForm.method !== 'GET' && (
                  <div>
                    <label className="os-label block mb-1">Body Template (hỗ trợ {'{{message}}'})</label>
                    <textarea
                      rows={3}
                      value={toolForm.bodyTemplate}
                      onChange={(e) => setToolForm({ ...toolForm, bodyTemplate: e.target.value })}
                      placeholder='{"query": "{{message}}"}'
                      className="os-input w-full px-3 py-1.5 text-xs font-mono"
                    />
                  </div>
                )}

                {toolTestOutput && (
                  <pre
                    className="rounded p-2.5 text-[11px] max-h-36 overflow-auto font-mono"
                    style={{
                      backgroundColor: 'var(--bg)',
                      border: '1px solid var(--hairline)',
                      color: '#38bdf8',
                    }}
                  >
                    {toolTestOutput}
                  </pre>
                )}

                <div className="flex items-center justify-between pt-2 gap-2">
                  <button
                    type="button"
                    onClick={handleTestTool}
                    disabled={testingTool || !toolForm.url}
                    className="os-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium disabled:opacity-50"
                  >
                    <FlaskConical className="w-3.5 h-3.5" style={{ color: '#38bdf8' }} />
                    {testingTool ? 'Đang gọi...' : 'Test API'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="os-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold uppercase tracking-wider disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Đang lưu...' : toolForm.id ? 'Lưu Tool' : 'Tạo Tool'}
                  </button>
                </div>
              </form>
            )}

            {/* MODE 3: SYSTEM PROMPT EDITOR */}
            {inspectorMode === 'prompt' && (
              <form onSubmit={handleSavePrompt} className="space-y-4">
                <div>
                  <div className="os-label mb-2">Áp dụng mẫu nhanh</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { key: 'cskh', label: 'Mẫu CSKH' },
                      { key: 'sales', label: 'Mẫu Bán hàng' },
                      { key: 'tech', label: 'Mẫu Kỹ thuật' },
                    ].map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => {
                          setPromptDraft(PROMPT_PRESETS[p.key]);
                          showToast(`Đã áp dụng ${p.label} (nhớ bấm Lưu)`);
                        }}
                        className="os-btn px-2.5 py-1 text-[11px]"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="os-label block mb-1.5">Nội dung System Prompt</label>
                  <textarea
                    rows={12}
                    value={promptDraft}
                    onChange={(e) => setPromptDraft(e.target.value)}
                    placeholder="Mô tả vai trò, giọng điệu, quy tắc trả lời của Bot..."
                    className="os-input w-full px-3 py-2.5 text-xs leading-relaxed"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="os-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold uppercase tracking-wider disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Đang lưu...' : 'Lưu System Prompt'}
                  </button>
                </div>
              </form>
            )}

            {/* MODE 4: AI ENGINE EDITOR */}
            {inspectorMode === 'ai' && (
              <form onSubmit={handleSaveAi} className="space-y-4">
                <div>
                  <label className="os-label block mb-1.5">Nhà cung cấp AI</label>
                  <select
                    value={aiForm.provider}
                    onChange={(e) => setAiForm({ ...aiForm, provider: e.target.value })}
                    className="os-input w-full px-3 py-2 text-sm"
                  >
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI / Compatible</option>
                    <option value="ollama">Ollama Local</option>
                    <option value="mock">Mock / Thử nghiệm</option>
                  </select>
                </div>

                <div>
                  <label className="os-label block mb-1.5">Model</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={aiForm.model}
                      onChange={(e) => setAiForm({ ...aiForm, model: e.target.value })}
                      className="os-input flex-1 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleLoadModels}
                      disabled={loadingModels}
                      className="os-btn inline-flex items-center gap-1 px-2.5 py-2 text-xs"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingModels ? 'animate-spin' : ''}`} />
                      Tải DS
                    </button>
                  </div>
                  {modelsList.length > 0 && (
                    <select
                      className="os-input mt-2 w-full px-3 py-1.5 text-xs os-accent"
                      value={modelsList.includes(aiForm.model) ? aiForm.model : ''}
                      onChange={(e) => {
                        if (e.target.value) setAiForm({ ...aiForm, model: e.target.value });
                      }}
                    >
                      <option value="">-- Chọn trong {modelsList.length} model --</option>
                      {modelsList.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="os-label block mb-1.5">Temperature</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="2"
                      value={aiForm.temperature}
                      onChange={(e) => setAiForm({ ...aiForm, temperature: e.target.value })}
                      className="os-input w-full px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="os-label block mb-1.5">History Limit</label>
                    <input
                      type="number"
                      min="0"
                      max="40"
                      value={aiForm.historyLimit}
                      onChange={(e) => setAiForm({ ...aiForm, historyLimit: e.target.value })}
                      className="os-input w-full px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="os-label block mb-1.5">Tin nhắn dự phòng (khi AI lỗi)</label>
                  <textarea
                    rows={3}
                    value={aiForm.fallbackMessage}
                    onChange={(e) => setAiForm({ ...aiForm, fallbackMessage: e.target.value })}
                    className="os-input w-full px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="os-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold uppercase tracking-wider disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Đang lưu...' : 'Lưu AI Engine'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
