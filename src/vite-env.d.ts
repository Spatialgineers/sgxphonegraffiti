/// <reference types="vite/client" />
declare const __MEDIAPIPE_VERSION__: string;
declare namespace React.JSX {
  interface IntrinsicElements {
    'sgx-titulo': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & { vivo?: string; oro?: string };
    'sgx-pass': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & { app: string };
  }
}
