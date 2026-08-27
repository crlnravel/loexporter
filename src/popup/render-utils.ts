import type { StartExportResponse } from '../shared/messages';

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character] || character;
  });
}

export function getCompletionState(
  response: Pick<StartExportResponse, 'summary' | 'warnings'>,
): 'completed' | 'completed-with-warnings' {
  const failed = response.summary?.failed || 0;
  const skipped = response.summary?.skipped || 0;
  const hasWarnings = (response.warnings?.length || 0) > 0;
  return failed > 0 || skipped > 0 || hasWarnings
    ? 'completed-with-warnings'
    : 'completed';
}

export function renderWarnings(warnings: string[] | undefined): string {
  if (!warnings || warnings.length === 0) {
    return '';
  }

  return `<ul class="warning-list">${warnings
    .map((warning) => `<li>${escapeHtml(warning)}</li>`)
    .join('')}</ul>`;
}
