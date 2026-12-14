/** The extension's `storage.local` slot for the issued pubnet analyze key (split out so the logic stays testable without a browser). */

import browser from "webextension-polyfill";
import type { KeySlot } from "./analyze-key";

const KEY = "baret.analyzeKey.pubnet.v1";

export const pubnetAnalyzeKeySlot: KeySlot = {
  async read() {
    const all = await browser.storage.local.get(KEY);
    const v = all[KEY];
    return typeof v === "string" && v ? v : null;
  },
  async write(key) {
    if (key) await browser.storage.local.set({ [KEY]: key });
    else await browser.storage.local.remove(KEY);
  },
};
