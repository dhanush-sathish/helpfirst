import type { ReactNode } from 'react';
import type { SupportVariant } from '../types/support';

interface SupportLayoutProps {
  variant: SupportVariant;
  articlesSection: ReactNode;
  contactFormSection: ReactNode;
}

/**
 * Thin layout component that controls the vertical order of the Suggested
 * Articles and Contact Form sections based on the experiment variant.
 */
export function SupportLayout({
  variant,
  articlesSection,
  contactFormSection,
}: SupportLayoutProps) {
  const orderedSections =
    variant === 'articles_first'
      ? [
          { key: 'articles', node: articlesSection },
          { key: 'contact', node: contactFormSection },
        ]
      : [
          { key: 'contact', node: contactFormSection },
          { key: 'articles', node: articlesSection },
        ];

  return (
    <div className="space-y-6">
      {orderedSections.map((section) => (
        <div key={section.key}>{section.node}</div>
      ))}
    </div>
  );
}
