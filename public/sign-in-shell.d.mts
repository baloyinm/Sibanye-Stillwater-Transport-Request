export declare const SAMPLE_WORDS: Readonly<{ heading: string; intro: string; button: string; banner: string; chip: string; off: string; unknown: string; failed: string; switcher: string }>;
export declare const SIGN_IN_ICON_NAMES: readonly string[];
export interface PlainSignInSettings {
  appName: string; logoSrc?: string; logoWordmark?: boolean; homeHref?: string; headerLinks?: { label: string; href: string }[];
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
/** 1.32.0 */
export type PlainFooter = NonNullable<PlainSignInSettings["footer"]>;
export interface PlainSiteHeaderSettings {
  appName: string; logoSrc?: string; logoWordmark?: boolean; homeHref?: string; headerLinks?: { label: string; href: string; current?: boolean }[];
  actionsHtml?: string; skip?: { href: string; label?: string }; standalone?: boolean;
  /** 1.34.0: the href (exactly as in headerLinks) of the page the person is on; that link gets aria-current="page". */
  current?: string;
}
export declare function renderSiteHeader(settings?: PlainSiteHeaderSettings): string;
export declare function renderSiteFooter(settings?: { appName?: string; footer?: PlainFooter; standalone?: boolean }): string;
/** 1.33.0: a sample button's accessible name, starting with its visible words, then "Continue as {name}" (WCAG 2.5.3). */
export declare function sampleButtonName(visible: string, name: string, template?: string): string;
/** 1.33.0: buttons in trusted HTML whose aria-label does not start with their visible words. */
export declare function labelHidesWords(html?: string | null): { label: string; visible: string }[];
