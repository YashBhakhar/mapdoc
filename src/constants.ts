export const TOOL_NAME = 'mapdoc';
export const CONFIG_FILE = `${TOOL_NAME}.config.json`;
export const CACHE_DIR = `.${TOOL_NAME}-cache`;
export const DEFAULT_OUT_DIR = 'docs';

export const ALWAYS_IGNORED = ['**/node_modules/**', '**/.git/**', `${CACHE_DIR}/**`];
