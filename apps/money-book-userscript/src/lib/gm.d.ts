// Violentmonkey / Tampermonkey GM_* API 앰비언트 선언.
// 빌드 시 esbuild define 으로 치환되는 상수도 함께 선언한다.

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_PUBLISHABLE_KEY__: string;
declare const __USERSCRIPT_VERSION__: string;

interface GMXHRResponse {
  status: number;
  statusText: string;
  responseText: string;
  readyState: number;
  responseHeaders: string;
}

interface GMXHRDetails {
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' | 'HEAD';
  url: string;
  headers?: Record<string, string>;
  data?: string;
  timeout?: number;
  responseType?: 'json' | 'text' | 'arraybuffer' | 'blob';
  onload?: (res: GMXHRResponse) => void;
  onerror?: (res: { error?: string } & Partial<GMXHRResponse>) => void;
  ontimeout?: () => void;
}

declare function GM_xmlhttpRequest(details: GMXHRDetails): { abort: () => void };

declare function GM_setValue(key: string, value: unknown): void;
declare function GM_getValue<T = unknown>(key: string, def?: T): T;
declare function GM_deleteValue(key: string): void;
declare function GM_addValueChangeListener(
  key: string,
  cb: (key: string, oldValue: unknown, newValue: unknown, remote: boolean) => void,
): number;
declare function GM_removeValueChangeListener(id: number): void;

interface GMOpenInTabOptions {
  active?: boolean;
  insert?: boolean;
  setParent?: boolean;
}
declare function GM_openInTab(url: string, options?: GMOpenInTabOptions | boolean): { close: () => void };
