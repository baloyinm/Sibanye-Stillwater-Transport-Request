export declare const SAMPLE_WORDS: Readonly<{ heading: string; intro: string; button: string; banner: string; chip: string; off: string; unknown: string; failed: string; switcher: string }>;
export declare const SIGN_IN_ICON_NAMES: readonly string[];
export interface PlainSignInSettings {
  appName: string; logoSrc?: string; homeHref?: string; headerLinks?: { label: string; href: string }[];
  title?: string; description?: string; formHtml?: string;
  welcome?: { eyebrow?: string; value?: string; lead?: string; features?: { icon?: string; title: string; text?: string }[]; audienceTitle?: string; audience?: string };
  sample?: { heading?: string; intro?: string; html?: string } | null;
  footer?: { owner?: string; year?: number; privacyHref?: string; helpHref?: string; helpLabel?: string; contactHref?: string; contactLabel?: string; version?: string; poweredBy?: boolean; poweredByText?: string };
}
export declare function renderSignInShell(settings?: PlainSignInSettings): string;
export declare function signInShellProblems(settings?: Partial<PlainSignInSettings>): string[];
export declare function signInIcon(name: string): string;
export declare function safeHref(href: unknown): string;
export declare function setFooterYear(root?: ParentNode | null, now?: Date): number;
