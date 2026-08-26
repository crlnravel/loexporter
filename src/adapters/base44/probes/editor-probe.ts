/**
 * Editor Probe for Base44 Discovery Spike.
 * Designed to be executed in the MAIN world via chrome.scripting.executeScript.
 * Inspects Monaco, CodeMirror, and active in-browser editor models.
 */

export interface MonacoModelReport {
  uri: string;
  path: string;
  language: string;
  lineCount: number;
  contentLength: number;
  contentSnippet: string;
  fullContent?: string;
}

export interface EditorProbeResult {
  timestamp: string;
  editorType: 'monaco' | 'codemirror' | 'ace' | 'multiple' | 'none';
  monaco: {
    present: boolean;
    modelsCount: number;
    models: MonacoModelReport[];
  };
  codeMirror: {
    present: boolean;
    version: 'cm5' | 'cm6' | 'unknown' | 'none';
    editorElementsCount: number;
    extractedTextSnippets: string[];
  };
  ace: {
    present: boolean;
    instancesCount: number;
  };
  activeFileContent?: string;
  activeFilePath?: string;
}

/**
 * Self-contained editor probe function.
 */
export function probeEditor(): EditorProbeResult {
  const result: EditorProbeResult = {
    timestamp: new Date().toISOString(),
    editorType: 'none',
    monaco: {
      present: false,
      modelsCount: 0,
      models: [],
    },
    codeMirror: {
      present: false,
      version: 'none',
      editorElementsCount: 0,
      extractedTextSnippets: [],
    },
    ace: {
      present: false,
      instancesCount: 0,
    },
  };

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return result;
  }

  const detectedEditors: string[] = [];

  // 1. Check Monaco Editor
  const win = window as unknown as Record<string, unknown>;
  const monaco = win['monaco'] as {
    editor?: {
      getModels?: () => Array<{
        uri?: { toString: () => string; path?: string };
        getValue?: () => string;
        getLanguageId?: () => string;
        getModeId?: () => string;
        getLineCount?: () => number;
      }>;
    };
  } | undefined;

  if (monaco && monaco.editor && typeof monaco.editor.getModels === 'function') {
    result.monaco.present = true;
    detectedEditors.push('monaco');

    try {
      const models = monaco.editor.getModels();
      result.monaco.modelsCount = models.length;

      for (const model of models) {
        const uriStr = model.uri ? model.uri.toString() : '';
        const pathStr = model.uri?.path || uriStr;
        const content = typeof model.getValue === 'function' ? model.getValue() : '';
        const lang =
          (typeof model.getLanguageId === 'function' && model.getLanguageId()) ||
          (typeof model.getModeId === 'function' && model.getModeId()) ||
          'unknown';
        const lineCount = typeof model.getLineCount === 'function' ? model.getLineCount() : 0;

        result.monaco.models.push({
          uri: uriStr,
          path: pathStr,
          language: lang,
          lineCount,
          contentLength: content.length,
          contentSnippet: content.slice(0, 200),
          fullContent: content,
        });
      }
    } catch {
      // Ignore monaco model extraction errors
    }
  }

  // 2. Check CodeMirror (CM5 & CM6)
  const cm6Elements = document.querySelectorAll('.cm-editor, .cm-content');
  const cm5Elements = document.querySelectorAll('.CodeMirror');

  if (cm6Elements.length > 0 || cm5Elements.length > 0) {
    result.codeMirror.present = true;
    detectedEditors.push('codemirror');
    result.codeMirror.editorElementsCount = cm6Elements.length + cm5Elements.length;

    if (cm6Elements.length > 0) {
      result.codeMirror.version = 'cm6';
      cm6Elements.forEach((el) => {
        const text = el.textContent || '';
        if (text.trim().length > 0) {
          result.codeMirror.extractedTextSnippets.push(text.slice(0, 200));
        }
      });
    } else if (cm5Elements.length > 0) {
      result.codeMirror.version = 'cm5';
      cm5Elements.forEach((el) => {
        const cmInstance = (el as unknown as Record<string, unknown>)['CodeMirror'] as {
          getValue?: () => string;
        } | undefined;
        if (cmInstance && typeof cmInstance.getValue === 'function') {
          try {
            const val = cmInstance.getValue();
            result.codeMirror.extractedTextSnippets.push(val.slice(0, 200));
          } catch {
            // Ignore
          }
        }
      });
    }
  }

  // 3. Check Ace Editor
  const aceGlobal = win['ace'] as { edit?: unknown } | undefined;
  const aceElements = document.querySelectorAll('.ace_editor');
  if (aceGlobal || aceElements.length > 0) {
    result.ace.present = true;
    result.ace.instancesCount = aceElements.length;
    detectedEditors.push('ace');
  }

  // Determine overall editor type
  if (detectedEditors.length === 1) {
    result.editorType = detectedEditors[0] as 'monaco' | 'codemirror' | 'ace';
  } else if (detectedEditors.length > 1) {
    result.editorType = 'multiple';
  } else {
    result.editorType = 'none';
  }

  return result;
}
