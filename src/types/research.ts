export type NodeStatus = "pending" | "running" | "done" | "error";

export type StepKind = "think" | "search" | "x" | "reddit" | "web";

export interface TraceSourceItem {
  title?: string;
  domain: string;
  url: string;
  favicon?: string;
  snippet?: string;
}

export type ResearchEvent =
  | { type: "step_start"; id: string; label: string; parentId?: string; kind?: StepKind; query?: string; count?: number; unit?: string }
  | { type: "step_update"; id: string; label?: string; status?: NodeStatus; count?: number; unit?: string }
  | {
      type: "source_found";
      id: string;
      parentId: string;
      title: string;
      url: string;
      domain: string;
      snippet?: string;
      date?: string;
    }
  | { type: "step_end"; id: string; status: "done" | "error"; error?: string }
  | { type: "answer_delta"; text: string }
  | {
      type: "step";
      id: string;
      kind: StepKind;
      text: string;
      query?: string;
      count?: number;
      unit?: string;
      parentId?: string;
    }
  | {
      type: "sources";
      parentId: string;
      items: TraceSourceItem[];
    }
  | { type: "done" };

export interface ResearchSource {
  id: string;
  index: number;
  title: string;
  url: string;
  domain: string;
  favicon?: string;
  snippet?: string;
  date?: string;
}

export interface ResearchNode {
  id: string;
  kind: "step" | "source";
  stepKind?: StepKind;
  label: string;
  query?: string;
  count?: number;
  unit?: string;
  status: NodeStatus;
  error?: string;
  parentId?: string;
  children: string[];
  source?: ResearchSource;
}

export interface ResearchTreeState {
  nodes: Record<string, ResearchNode>;
  rootIds: string[];
  sources: ResearchSource[];
  startedAt: number;
  endedAt?: number;
  answerText: string;
  status: "idle" | "running" | "done" | "error" | "stopped";
  currentLabel: string;
}

export function createInitialResearchState(startedAt = Date.now()): ResearchTreeState {
  return {
    nodes: {},
    rootIds: [],
    sources: [],
    startedAt,
    answerText: "",
    status: "running",
    currentLabel: "Understanding your question",
  };
}

export function researchReducer(
  state: ResearchTreeState,
  event: ResearchEvent
): ResearchTreeState {
  switch (event.type) {
    case "step_start": {
      const existing = state.nodes[event.id];
      const inferredKind: StepKind =
        event.kind ||
        (event.id === "search" || event.id.startsWith("q_") ? "search" : "think");
      const nextNode: ResearchNode = existing
        ? {
            ...existing,
            label: event.label,
            status: "running",
            stepKind: inferredKind,
            ...(event.query !== undefined ? { query: event.query } : {}),
            ...(event.count !== undefined ? { count: event.count } : {}),
            ...(event.unit !== undefined ? { unit: event.unit } : {}),
          }
        : {
            id: event.id,
            kind: "step",
            stepKind: inferredKind,
            label: event.label,
            query: event.query,
            count: event.count,
            unit: event.unit,
            status: "running",
            parentId: event.parentId,
            children: [],
          };

      const nodes = { ...state.nodes, [event.id]: nextNode };
      let rootIds = state.rootIds;

      if (event.parentId && nodes[event.parentId]) {
        const parent = nodes[event.parentId];
        if (!parent.children.includes(event.id)) {
          nodes[event.parentId] = {
            ...parent,
            children: [...parent.children, event.id],
          };
        }
      } else if (!event.parentId && !rootIds.includes(event.id)) {
        rootIds = [...rootIds, event.id];
      }

      return {
        ...state,
        nodes,
        rootIds,
        currentLabel: event.label,
      };
    }

    case "step": {
      const existing = state.nodes[event.id];
      const nextNode: ResearchNode = existing
        ? {
            ...existing,
            label: event.text,
            stepKind: event.kind,
            query: event.query,
            count: event.count,
            unit: event.unit,
            status: "running",
          }
        : {
            id: event.id,
            kind: "step",
            stepKind: event.kind,
            label: event.text,
            query: event.query,
            count: event.count,
            unit: event.unit,
            status: "running",
            parentId: event.parentId,
            children: [],
          };

      const nodes = { ...state.nodes, [event.id]: nextNode };
      let rootIds = state.rootIds;
      if (event.parentId && nodes[event.parentId]) {
        const parent = nodes[event.parentId];
        if (!parent.children.includes(event.id)) {
          nodes[event.parentId] = {
            ...parent,
            children: [...parent.children, event.id],
          };
        }
      } else if (!event.parentId && !rootIds.includes(event.id)) {
        rootIds = [...rootIds, event.id];
      }

      return {
        ...state,
        nodes,
        rootIds,
        currentLabel: event.text,
      };
    }

    case "step_update": {
      const existing = state.nodes[event.id];
      if (!existing) return state;
      const nextNode: ResearchNode = {
        ...existing,
        ...(event.label !== undefined ? { label: event.label } : {}),
        ...(event.status !== undefined ? { status: event.status } : {}),
        ...(event.count !== undefined ? { count: event.count } : {}),
        ...(event.unit !== undefined ? { unit: event.unit } : {}),
      };
      return {
        ...state,
        nodes: { ...state.nodes, [event.id]: nextNode },
        ...(event.label ? { currentLabel: event.label } : {}),
      };
    }

    case "source_found": {
      const sourceIndex =
        state.sources.findIndex((s) => s.url === event.url) !== -1
          ? state.sources.find((s) => s.url === event.url)!.index
          : state.sources.length + 1;

      const source: ResearchSource = {
        id: event.id,
        index: sourceIndex,
        title: event.title,
        url: event.url,
        domain: event.domain,
        snippet: event.snippet,
        date: event.date,
      };

      const nextSources = state.sources.some((s) => s.url === event.url)
        ? state.sources
        : [...state.sources, source];

      const sourceNode: ResearchNode = {
        id: event.id,
        kind: "source",
        label: event.title,
        status: "done",
        parentId: event.parentId,
        children: [],
        source,
      };

      const nodes = { ...state.nodes, [event.id]: sourceNode };
      if (event.parentId && nodes[event.parentId]) {
        const parent = nodes[event.parentId];
        if (!parent.children.includes(event.id)) {
          nodes[event.parentId] = {
            ...parent,
            children: [...parent.children, event.id],
          };
        }
      }

      return {
        ...state,
        nodes,
        sources: nextSources,
      };
    }

    case "sources": {
      let nextState = state;
      event.items.forEach((item, idx) => {
        nextState = researchReducer(nextState, {
          type: "source_found",
          id: `src_${nextState.sources.length + idx + 1}`,
          parentId: event.parentId,
          title: item.title || item.domain,
          url: item.url,
          domain: item.domain,
          snippet: item.snippet,
        });
      });
      return nextState;
    }

    case "step_end": {
      const existing = state.nodes[event.id];
      if (!existing) return state;
      return {
        ...state,
        nodes: {
          ...state.nodes,
          [event.id]: {
            ...existing,
            status: event.status,
            ...(event.error ? { error: event.error } : {}),
          },
        },
      };
    }

    case "answer_delta": {
      return {
        ...state,
        answerText: state.answerText + event.text,
      };
    }

    case "done": {
      const nodes = { ...state.nodes };
      Object.keys(nodes).forEach((id) => {
        if (nodes[id].status === "running") {
          nodes[id] = { ...nodes[id], status: "done" };
        }
      });
      return {
        ...state,
        nodes,
        status: "done",
        endedAt: Date.now(),
      };
    }

    default:
      return state;
  }
}
