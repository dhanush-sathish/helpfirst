export type Persona = 'simple_issue' | 'complex_issue' | 'browser';
export type Variant = 'articles_first' | 'form_first';

export interface CliOptions {
  visitors: number;
  concurrency: number;
  start: number;
  seed: number;
  baseUrl: string;
  headed: boolean;
}

export interface TicketTemplate {
  subject: string;
  message: string;
}

export interface BehaviorModel {
  delays: {
    minMs: number;
    maxMs: number;
    flushWaitMs: number;
  };
  personas: Record<Persona, number>;
  behaviors: {
    simple_issue: {
      articles_first: {
        minArticles: number;
        maxArticles: number;
        yesAndLeaveProb: number;
        noAndTicketProb: number;
        directTicketProb: number;
      };
      form_first: {
        immediateTicketProb: number;
      };
    };
    complex_issue: {
      openArticleProb: number;
      clickNoIfOpenedProb: number;
      submitTicketProb: number;
    };
    browser: {
      minArticles: number;
      maxArticles: number;
      leaveWithoutTicketProb: number;
    };
  };
  tickets: TicketTemplate[];
}

export type VisitorStatus = 'ok' | 'failed' | 'no_events_expected';

export interface VisitorResult {
  visitor_id: string;
  persona: Persona;
  variant: Variant | 'unknown';
  articles_opened: number;
  helpful: number;
  not_helpful: number;
  ticket_submitted: boolean;
  status: VisitorStatus;
  flagsmith_requests: number;
  attempts: number;
  failure_reason: string;
}
