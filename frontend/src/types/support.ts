export type SupportVariant = 'articles_first' | 'form_first';

export interface Article {
  id: number;
  title: string;
  summary: string;
  body: string;
  category: string;
}

export interface TicketCreatePayload {
  visitor_id: string;
  subject: string;
  message: string;
}

export interface TicketResponse {
  id: number;
  visitor_id: string;
  subject: string;
  message: string;
  created_at: string;
}

export interface InteractionEvent {
  component: 'suggested_articles' | 'contact_form' | 'article_detail';
  action: string;
  metadata?: Record<string, string | number | boolean>;
}

export type OnInteractCallback = (event: InteractionEvent) => void;
