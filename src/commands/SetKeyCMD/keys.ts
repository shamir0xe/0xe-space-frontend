/**
 * The site settings an admin can edit with `set_key <key>` (stored in the
 * backend's key/value store). Shared by set_key and help so they can't drift.
 */
export const EDITABLE_KEYS: ReadonlyArray<{ key: string; description: string }> = [
  { key: "about_me", description: "Markdown text shown by about_me" },
  { key: "cv", description: "Markdown resume shown by cv" },
  { key: "github", description: "GitHub profile URL (github, socials)" },
  { key: "twitter", description: "Twitter profile URL (twitter, socials)" },
  { key: "youtube", description: "YouTube channel URL (youtube, socials)" },
  { key: "leetcode", description: "LeetCode profile URL (leetcode, socials)" },
  { key: "codeforces", description: "Codeforces profile URL (codeforces, socials)" },
  { key: "topcoder", description: "Topcoder profile URL (topcoder, socials)" },
];

export const isEditableKey = (key: string | undefined): boolean =>
  key !== undefined && EDITABLE_KEYS.some((k) => k.key === key);
