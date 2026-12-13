/** The cache of what the server has, set up for a server on this machine. */
import { QueryClient } from "@tanstack/react-query";
import { mutationCache } from "./operations.ts";

/**
 * An error is a real one, so trying again only delays showing it, and being
 * offline is no reason to wait.
 */
export const createClient = () =>
  new QueryClient({
    mutationCache,
    defaultOptions: {
      queries: { retry: false, networkMode: "always" },
      mutations: { networkMode: "always" },
    },
  });
