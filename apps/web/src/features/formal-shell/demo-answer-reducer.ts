import { DEMO_ANSWER_ID } from '@wild-force/contracts/demo-chat';
import type {
  DemoAnswerBlock,
  DemoChatEvent,
  DemoSource,
} from '@wild-force/contracts/demo-chat';

type ActiveDemoAnswer = {
  generation: number;
  question: string;
  answerId: typeof DEMO_ANSWER_ID | null;
  blocks: DemoAnswerBlock[];
};

export type DemoAnswerState =
  | { status: 'idle' }
  | (ActiveDemoAnswer & {
      status: 'generating';
      sources: DemoSource[];
    })
  | (ActiveDemoAnswer & { status: 'stopped'; sources: [] })
  | (ActiveDemoAnswer & {
      status: 'failed';
      sources: [];
      message: string;
    })
  | (Omit<ActiveDemoAnswer, 'answerId'> & {
      status: 'complete';
      answerId: typeof DEMO_ANSWER_ID;
      sources: [DemoSource, DemoSource];
    });

export type DemoAnswerAction =
  | { type: 'begin'; generation: number; question: string }
  | { type: 'event'; generation: number; event: DemoChatEvent }
  | { type: 'stop'; generation: number }
  | { type: 'fail'; generation: number; message: string }
  | { type: 'reset' };

export const INITIAL_DEMO_ANSWER_STATE: DemoAnswerState = { status: 'idle' };

export function demoAnswerReducer(
  state: DemoAnswerState,
  action: DemoAnswerAction,
): DemoAnswerState {
  if (action.type === 'reset') return INITIAL_DEMO_ANSWER_STATE;

  if (action.type === 'begin') {
    if ('generation' in state && action.generation <= state.generation) {
      return state;
    }
    return {
      status: 'generating',
      generation: action.generation,
      question: action.question,
      answerId: null,
      blocks: [],
      sources: [],
    };
  }

  if (
    state.status !== 'generating' ||
    action.generation !== state.generation
  ) {
    return state;
  }

  if (action.type === 'stop') {
    return { ...state, status: 'stopped', sources: [] };
  }
  if (action.type === 'fail') {
    return {
      ...state,
      status: 'failed',
      sources: [],
      message: action.message,
    };
  }

  const event = action.event;
  switch (event.type) {
    case 'answer-start':
      return state.answerId === null
        ? { ...state, answerId: event.answerId }
        : state;
    case 'answer-block':
      if (
        state.answerId !== event.answerId ||
        event.index !== state.blocks.length ||
        state.sources.length !== 0
      ) {
        return state;
      }
      return {
        ...state,
        blocks: [...state.blocks, event.block],
      };
    case 'answer-sources':
      if (
        state.answerId !== event.answerId ||
        state.blocks.length !== 3 ||
        state.sources.length !== 0
      ) {
        return state;
      }
      return { ...state, sources: event.sources };
    case 'answer-complete': {
      const firstSource = state.sources[0];
      const secondSource = state.sources[1];
      if (
        state.answerId !== event.answerId ||
        state.blocks.length !== 3 ||
        !firstSource ||
        !secondSource ||
        state.sources.length !== 2
      ) {
        return state;
      }
      return {
        ...state,
        status: 'complete',
        answerId: event.answerId,
        sources: [firstSource, secondSource],
      };
    }
    case 'answer-error':
      if (
        state.answerId !== event.answerId ||
        state.blocks.length !== 1 ||
        state.sources.length !== 0
      ) {
        return state;
      }
      return {
        ...state,
        status: 'failed',
        sources: [],
        message: event.message,
      };
  }
}
