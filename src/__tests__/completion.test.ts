import { describe, expect, it, vi } from "vitest";
import ViTerminal from "@/helpers/terminals/viTerminal";
import { complete } from "@/helpers/completion";
import CommandTypes from "@/commands/types";

const NAMES = Object.values(CommandTypes) as string[];

describe("complete", () => {
  it("fills in the only match, with a space after it", () => {
    expect(complete("fla", 3, NAMES)).toEqual({ line: "flash-card ", cursor: 11 });
    expect(complete("  tr", 4, NAMES)).toEqual({ line: "  translate ", cursor: 12 });
  });

  it("keeps what comes after the command and steps over its space", () => {
    expect(complete("fla ls", 3, NAMES)).toEqual({ line: "flash-card ls", cursor: 11 });
  });

  it("fills several matches up to where they differ, then lists them", () => {
    expect(complete("l", 1, NAMES)).toEqual({ line: "l", cursor: 1, candidates: ["leetcode", "lobby", "login", "logout", "ls"] });
    expect(complete("logo", 4, NAMES)).toEqual({ line: "logout ", cursor: 7 });
    expect(complete("re", 2, ["reload", "register"])).toEqual({ line: "re", cursor: 2, candidates: ["register", "reload"] });
    expect(complete("se", 2, ["set_key", "set_name"])).toEqual({ line: "set_", cursor: 4 });
    expect(complete("log", 3, NAMES)).toEqual({ line: "log", cursor: 3, candidates: ["login", "logout"] });
    expect(complete("", 0, ["b", "a"])).toEqual({ line: "", cursor: 0, candidates: ["a", "b"] });
  });

  it("does nothing past the command name, mid-word, or without a match", () => {
    expect(complete("lobby jo", 8, NAMES)).toBeNull();
    expect(complete("flash", 3, NAMES)).toBeNull();
    expect(complete("zzz", 3, NAMES)).toBeNull();
  });

  it("knows the flash card commands", () => {
    expect(complete("flash-card", 10, NAMES)).toEqual({ line: "flash-card ", cursor: 11 });
  });
});

describe("Tab in the terminal", () => {
  const setup = (secret = false) => {
    const line = document.createElement("div");
    const cursor = document.createElement("div");
    const onComplete = vi.fn((l: string, c: number) => complete(l, c, NAMES));
    const [closure, press] = ViTerminal({
      secretRef: { current: secret },
      ref: { current: line },
      cursorRef: { current: cursor },
      onComplete,
    });
    const tab = () => {
      const e = { key: "Tab", preventDefault: vi.fn() };
      press(e as unknown as KeyboardEvent);
      return e.preventDefault;
    };
    const type = (s: string) => [...s].forEach((k) => press({ key: k } as KeyboardEvent));
    return { line, cursor, onComplete, closure, tab, type, press };
  };

  it("completes the command and keeps the focus in the terminal", () => {
    const t = setup();
    t.type("fla");
    const prevented = t.tab();
    expect(prevented).toHaveBeenCalled();
    expect(t.line.textContent).toBe("flash-card ");
    expect(t.cursor.style.left).toBe("11ch");
    t.type("ls");
    expect(t.line.textContent).toBe("flash-card\u00a0ls");
    t.closure();
  });

  it("doesn't complete in normal mode or while a secret is typed", () => {
    const normal = setup();
    normal.type("fla");
    normal.press({ key: "Escape" } as KeyboardEvent);
    normal.tab();
    expect(normal.onComplete).not.toHaveBeenCalled();
    normal.closure();

    const secret = setup(true);
    secret.type("fla");
    expect(secret.tab()).toHaveBeenCalled();
    expect(secret.onComplete).not.toHaveBeenCalled();
    secret.closure();
  });
});
