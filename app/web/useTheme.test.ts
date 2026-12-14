import { act } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { run, setSystem } from "./testing.tsx";
import { chooseTheme, useTheme } from "./useTheme.ts";

vi.mock("./api.ts");

const nothing = { look: null, light: null, dark: null };
test.each([
  ["nothing kept, on a light system", nothing, false, "github-light-default"],
  ["nothing kept, on a dark system", nothing, true, "catppuccin-mocha"],
  ["a look wins over the system", { ...nothing, look: "light" }, true, "github-light-default"],
  ["a look that is neither follows the system", { ...nothing, look: "sepia" }, true, "catppuccin-mocha"],
  ["each scheme has its own theme", { look: null, light: "zenbones", dark: "vesper" }, true, "vesper"],
  ["and the other", { look: null, light: "zenbones", dark: "vesper" }, false, "zenbones"],
  ["an id that is gone", { ...nothing, dark: "dracula" }, true, "catppuccin-mocha"],
  ["a dark theme for the light look", { ...nothing, light: "vesper" }, false, "github-light-default"],
])("%s", (_, kept, systemIsDark, id) => {
  expect(chooseTheme(kept, systemIsDark).id).toBe(id);
});

const on = () => document.documentElement.dataset["theme"];

test("the page follows the system, and follows it again when it changes", () => {
  setSystem("light");
  const { result } = run(useTheme);
  expect(on()).toBe("github-light-default");
  act(() => setSystem("dark"));
  expect(on()).toBe("catppuccin-mocha");
  act(() => result.current.setLook("light"));
  expect(on()).toBe("github-light-default");
  act(() => setSystem("light"));
  act(() => result.current.setLook("dark"));
  expect(on()).toBe("catppuccin-mocha");
});

test("a choice is kept for a page opened later, and a default is not kept", () => {
  const first = run(useTheme).result;
  act(() => first.current.setLook("dark"));
  act(() => first.current.setTheme("dark", "aura"));
  expect(run(useTheme).result.current.showing.name).toBe("Aura");
  expect(localStorage.getItem("dark-theme")).toBe("aura");
  act(() => first.current.setTheme("dark", "catppuccin-mocha"));
  act(() => first.current.setLook("system"));
  expect(localStorage).toHaveLength(0);
});

test("a choice made in another tab shows here", () => {
  run(useTheme);
  act(() => {
    localStorage.setItem("dark-theme", "vesper");
    window.dispatchEvent(new StorageEvent("storage"));
  });
  expect(on()).toBe("vesper");
});
