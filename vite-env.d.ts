/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_TAROT_API_ENDPOINT?: string;
    readonly VITE_TAROT_MODEL?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
